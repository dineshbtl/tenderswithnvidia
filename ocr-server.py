"""
OCR Router Server
Routes documents to Apple Vision (simpleocr) for English/Latin or Surya OCR for Hindi/Devanagari.
Default port 8100 (set OCR_PORT), proxied by Vite at /ocr-api.

Heavy deps (torch/surya) load lazily so GET /health returns immediately after boot.
"""

import importlib.util
import json
import os
import subprocess
import tempfile
import unicodedata
from pathlib import Path

from flask import Flask, jsonify, request

app = Flask(__name__)

_surya_det = None
_surya_rec = None


def _surya_package_installed() -> bool:
    return importlib.util.find_spec("surya") is not None

DEVANAGARI_RANGE = range(0x0900, 0x0980)


def _is_devanagari(char: str) -> bool:
    return ord(char) in DEVANAGARI_RANGE


def detect_script(text: str) -> str:
    """Heuristic: if >5% of alpha chars are Devanagari, treat as Hindi."""
    if not text:
        return "latin"
    alpha = [c for c in text if unicodedata.category(c).startswith("L")]
    if not alpha:
        return "latin"
    deva_count = sum(1 for c in alpha if _is_devanagari(c))
    ratio = deva_count / len(alpha)
    return "devanagari" if ratio > 0.05 else "latin"


def _load_surya():
    global _surya_det, _surya_rec
    from surya.detection import DetectionPredictor
    from surya.recognition import RecognitionPredictor

    if _surya_det is None:
        _surya_det = DetectionPredictor()
    if _surya_rec is None:
        _surya_rec = RecognitionPredictor()
    return _surya_det, _surya_rec


def _simpleocr_mode() -> str:
    """accurate = slower, better; fast = much faster on long PDFs (default)."""
    m = (os.environ.get("SIMPLEOCR_MODE") or "fast").strip().lower()
    return m if m in ("fast", "accurate") else "fast"


def ocr_with_simpleocr(
    file_path: str,
    languages: str = "en-US,hi-IN",
    *,
    mode: str | None = None,
) -> dict:
    """Use Apple Vision Framework via simpleocr CLI."""
    m = mode if mode in ("fast", "accurate") else _simpleocr_mode()
    result = subprocess.run(
        ["simpleocr", file_path, "--lang", languages, "--format", "json", "--mode", m],
        capture_output=True,
        text=True,
        timeout=int(os.environ.get("SIMPLEOCR_TIMEOUT_SEC", "600")),
    )
    if result.returncode != 0:
        raise RuntimeError(f"simpleocr failed: {result.stderr}")
    try:
        data = json.loads(result.stdout)
    except json.JSONDecodeError:
        return {"text": result.stdout.strip(), "blocks": [], "engine": "apple-vision"}

    if isinstance(data, list):
        full_text = "\n".join(item.get("text", "") for item in data)
        return {"text": full_text, "blocks": data, "engine": "apple-vision"}
    return {"text": data.get("text", ""), "blocks": data.get("blocks", []), "engine": "apple-vision"}


def ocr_with_surya(file_path: str, languages: list[str] | None = None) -> dict:
    """Use Surya OCR for Hindi/Devanagari recognition."""
    if not _surya_package_installed():
        raise RuntimeError("Surya OCR not installed. Run: source ocr-env/bin/activate && pip install surya-ocr")

    from PIL import Image
    from pypdfium2 import PdfDocument
    langs = languages or ["hi", "en"]
    det, rec = _load_surya()

    ext = Path(file_path).suffix.lower()
    images = []
    if ext == ".pdf":
        pdf = PdfDocument(file_path)
        for i in range(len(pdf)):
            page = pdf[i]
            bitmap = page.render(scale=2)
            pil_img = bitmap.to_pil()
            images.append(pil_img)
    else:
        images.append(Image.open(file_path))

    all_text = []
    all_blocks = []
    for page_idx, img in enumerate(images):
        predictions = rec([img], langs, det)
        page_text_lines = []
        for pred in predictions:
            for line in pred.text_lines:
                page_text_lines.append(line.text)
                all_blocks.append({
                    "page": page_idx + 1,
                    "text": line.text,
                    "confidence": round(line.confidence, 3),
                    "bbox": line.bbox,
                })
        all_text.append("\n".join(page_text_lines))

    return {
        "text": "\n\n--- PAGE BREAK ---\n\n".join(all_text),
        "blocks": all_blocks,
        "pages": len(images),
        "engine": "surya",
    }


def sample_text_from_pdf(file_path: str) -> str:
    """Extract a small text sample to detect script before full OCR."""
    try:
        result = subprocess.run(
            ["simpleocr", file_path, "--lang", "en-US,hi-IN", "--format", "plain", "--mode", "fast"],
            capture_output=True,
            text=True,
            timeout=15,
        )
        if result.returncode == 0:
            return result.stdout[:2000]
    except Exception:
        pass
    return ""


@app.route("/health", methods=["GET"])
def health():
    return jsonify({
        "status": "ok",
        "engines": {
            "apple_vision": True,
            "surya": _surya_package_installed(),
        },
    })


@app.route("/v1/ocr", methods=["POST"])
def ocr_endpoint():
    """
    POST /v1/ocr
    Body: multipart/form-data with 'file' field
    Optional query params:
      - engine: 'auto' (default), 'apple-vision', 'surya'
      - languages: comma-separated codes (e.g. 'hi,en')
    """
    if "file" not in request.files:
        return jsonify({"error": "No file provided"}), 400

    uploaded = request.files["file"]
    engine_pref = request.form.get("engine", "auto")
    lang_str = request.form.get("languages", "")
    # Per-request override: fast (default) or accurate — matches SIMPLEOCR_MODE env
    simpleocr_mode_req = request.form.get("simpleocr_mode", "").strip().lower()
    simpleocr_mode: str | None = (
        simpleocr_mode_req if simpleocr_mode_req in ("fast", "accurate") else None
    )

    suffix = Path(uploaded.filename or "doc.pdf").suffix
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        uploaded.save(tmp)
        tmp_path = tmp.name

    try:
        if engine_pref == "apple-vision":
            result = ocr_with_simpleocr(tmp_path, mode=simpleocr_mode)
        elif engine_pref == "surya":
            langs = lang_str.split(",") if lang_str else ["hi", "en"]
            result = ocr_with_surya(tmp_path, langs)
        else:
            sample = sample_text_from_pdf(tmp_path)
            script = detect_script(sample)

            if script == "devanagari" and _surya_package_installed():
                langs = lang_str.split(",") if lang_str else ["hi", "en"]
                result = ocr_with_surya(tmp_path, langs)
            else:
                lang_codes = lang_str if lang_str else "en-US,hi-IN"
                result = ocr_with_simpleocr(tmp_path, lang_codes, mode=simpleocr_mode)

        result["detected_script"] = detect_script(result.get("text", "")[:2000])

        if result["detected_script"] == "devanagari":
            result["needs_translation"] = True
        else:
            result["needs_translation"] = False

        return jsonify(result)

    except Exception as e:
        return jsonify({"error": str(e)}), 500
    finally:
        os.unlink(tmp_path)


@app.route("/v1/detect-script", methods=["POST"])
def detect_script_endpoint():
    """Quick script detection from text snippet."""
    data = request.get_json(silent=True) or {}
    text = data.get("text", "")
    return jsonify({"script": detect_script(text)})


if __name__ == "__main__":
    port = int(os.environ.get("OCR_PORT", "8100"))
    print(f"OCR Router Server starting on port {port}")
    print(f"  Apple Vision (simpleocr): available")
    print(f"  Surya OCR (Hindi/Devanagari): {'available' if _surya_package_installed() else 'NOT available'}")
    app.run(host="0.0.0.0", port=port, debug=False)

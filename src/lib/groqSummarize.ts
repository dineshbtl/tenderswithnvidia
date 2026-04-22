import * as pdfjsLib from "pdfjs-dist";
import PdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { getLLMConfig, llmChat, getGroqVisionConfig } from "./llmClient";

// Use the locally bundled worker (served by Vite) — no CDN required
pdfjsLib.GlobalWorkerOptions.workerSrc = PdfWorkerUrl;

/** Console timing for slow-path debugging (filter DevTools by "TenderPerf"). */
function tenderPerf(phase: string, ms: number, detail?: string): void {
  const d = detail ? ` ${detail}` : "";
  console.info(`[TenderPerf] ${phase}: ${Math.round(ms)}ms${d}`);
}

/**
 * Extracts all text from a PDF given its binary data.
 */
function getPdfMaxPagesEnv(): number | null {
  const v = import.meta.env.VITE_PDF_MAX_PAGES;
  if (v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

export function extractPdfFromArrayBuffer(arrayBuffer: ArrayBuffer): Promise<string> {
  return (async () => {
    const tPdf = typeof performance !== "undefined" ? performance.now() : 0;
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const maxPages = getPdfMaxPagesEnv();
    const pageCount = maxPages != null ? Math.min(pdf.numPages, maxPages) : pdf.numPages;
    if (maxPages != null && pdf.numPages > maxPages) {
      console.info(
        `[pdfjs] VITE_PDF_MAX_PAGES=${maxPages}: extracting first ${pageCount} of ${pdf.numPages} pages (faster triage; late pages omitted).`,
      );
    }
    const pages: string[] = [];
    for (let i = 1; i <= pageCount; i++) {
      try {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ");
        pages.push(pageText);
      } catch (e) {
        console.warn(`[pdfjs] Failed to read page ${i}:`, e);
      }
    }
    
    let fullText = pages.join("\n\n");
    
    // ── RESCUE MODE: Fallback if standard extraction found almost nothing ──
    if (fullText.trim().length < 50) {
      console.warn(`[pdfjs] Rescue Mode triggered for "${pdf.numPages}" pages (found only ${fullText.length} chars). Scanning raw binary...`);
      const rescueText = await extractDocBinaryText(arrayBuffer);
      if (rescueText.length > fullText.length) {
        console.log(`[pdfjs] Rescue Mode succeeded: extracted ${rescueText.length} chars via binary scan.`);
        fullText = rescueText;
      }
    }

    console.log(`[pdfjs] Total chars extracted: ${fullText.length}`);
    if (typeof performance !== "undefined") {
      tenderPerf("pdfjs:allPages", performance.now() - tPdf, `${pdf.numPages} pages ${fullText.length}ch`);
    }
    return fullText;
  })();
}

/**
 * Extracts all text from a PDF at the given URL.
 * Returns the full extracted text (all pages concatenated).
 */
export async function extractPdfText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch PDF: ${response.statusText}`);
  const arrayBuffer = await response.arrayBuffer();
  return extractPdfFromArrayBuffer(arrayBuffer);
}

/**
 * Extracts all text from a DOCX file at the given URL using mammoth.
 */
export async function extractDocxText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch document: ${response.statusText}`);
  const arrayBuffer = await response.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

/**
 * Extracts text from an old binary .doc file.
 * Strategy:
 *  1. Try mammoth first — it works on some .doc files that are actually OOXML.
 *  2. Fall back to raw byte scanning: collect printable ASCII runs ≥ 5 chars.
 *     This is imperfect but yields enough text for AI summarization.
 */
async function extractDocBinaryText(arrayBuffer: ArrayBuffer): Promise<string> {
  // Attempt 1: mammoth (works when .doc is actually OOXML mislabelled)
  try {
    const result = await mammoth.extractRawText({ arrayBuffer });
    if (result.value && result.value.trim().length > 100) {
      return result.value;
    }
  } catch {
    // mammoth failed — fall through to binary scan
  }

  // Attempt 2: raw binary text extraction
  const bytes = new Uint8Array(arrayBuffer);
  const chunks: string[] = [];
  let cur: number[] = [];

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 32 && b <= 126) {
      cur.push(b);
    } else {
      if (cur.length >= 6) chunks.push(String.fromCharCode(...cur));
      cur = [];
    }
    // Also capture simple UTF-16 LE (common in .doc) — even bytes are often text
    if (i + 1 < bytes.length && bytes[i + 1] === 0 && b >= 32 && b <= 126) {
      // skip — will be picked up by the ASCII scan above
    }
  }
  if (cur.length >= 6) chunks.push(String.fromCharCode(...cur));

  // Keep only chunks that look like words (have at least 3 consecutive letters)
  const text = chunks
    .filter((s) => /[a-zA-Z]{3,}/.test(s))
    .join("\n");

  if (!text.trim()) {
    throw new Error(
      "Could not extract readable text from this .doc file. It may be password-protected or contain only images. Try re-saving it as .docx from Microsoft Word."
    );
  }
  return text;
}

/**
 * Extracts text from an Excel file (.xls or .xlsx) at the given URL.
 * Each sheet is dumped as CSV-like text with a "Sheet: Name" header for the LLM.
 */
export async function extractExcelText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch Excel file: ${response.statusText}`);
  const arrayBuffer = await response.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false, strip: true });
    if (csv.trim()) parts.push(`Sheet: ${sheetName}\n${csv}`);
  }
  if (!parts.length) throw new Error("Excel file has no readable sheets or data.");
  return parts.join("\n\n");
}

/**
 * Extracts document text from binary data (when fetch fails or data is already loaded).
 * Use when public_url fetch returns 400/403 (e.g. Supabase storage with restricted access).
 */
// export async function extractDocumentTextFromBuffer(
//   arrayBuffer: ArrayBuffer,
//   fileName: string
// ): Promise<string> {
//   const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
//   if (ext === "pdf") return extractPdfFromArrayBuffer(arrayBuffer);
//   if (ext === "docx") {
//     const result = await mammoth.extractRawText({ arrayBuffer });
//     return result.value;
//   }
//   if (ext === "doc") return extractDocBinaryText(arrayBuffer);
//   if (ext === "xls" || ext === "xlsx") {
//     const workbook = XLSX.read(arrayBuffer, { type: "array" });
//     const parts: string[] = [];
//     for (const sheetName of workbook.SheetNames) {
//       const sheet = workbook.Sheets[sheetName];
//       if (!sheet) continue;
//       const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false, strip: true });
//       if (csv.trim()) parts.push(`Sheet: ${sheetName}\n${csv}`);
//     }
//     if (!parts.length) throw new Error("Excel file has no readable sheets or data.");
//     return parts.join("\n\n");
//   }
//   throw new Error(`UNSUPPORTED_TYPE:${ext.toUpperCase()}`);
// }


export interface ExtractionResult {
  text: string;
  tables?: Array<{ caption: string; data: string[][] }>;
  pages?: number;
}

/**
 * Detects if a PDF is scanned (image-based) or a text document.
 * Returns true if scanned, false if text-based.
 */
export async function isPdfScanned(arrayBuffer: ArrayBuffer): Promise<boolean> {
  try {
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    // Check first 3 pages (or fewer if document is shorter)
    const numPagesToCheck = Math.min(pdf.numPages, 3);
    let totalTextChars = 0;

    for (let i = 1; i <= numPagesToCheck; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      totalTextChars += content.items.reduce((acc, item) => acc + (("str" in item) ? item.str.length : 0), 0);
    }

    const avgChars = totalTextChars / numPagesToCheck;
    console.log(`[PDF Detection] "${numPagesToCheck}" pages checked. Avg chars/page: ${avgChars.toFixed(0)}`);
    
    // Threshold: 100 characters per page. 
    // Digitally created PDFs usually have thousands.
    // If it's exactly 0, we might have a locked PDF or weird encoding.
    if (totalTextChars === 0) {
      console.warn(`[PDF Detection] ZERO text found via standard reader. PDF might be a "print-to-image" scan or have non-standard encoding.`);
    }

    return avgChars < 100;
  } catch (err) {
    console.warn("[PDF Detection] Failed to analyze PDF, assuming scanned:", err);
    return true; 
  }
}

/**
 * Unified OCR via the local router (ocr-server.py).
 * Auto-detects script (Latin vs Devanagari) and routes to Apple Vision or Surya.
 * If the OCR server is down, falls back to local OCR endpoint / pdfjs.
 */
async function ocrViaRouter(
  arrayBuffer: ArrayBuffer,
  fileName: string,
  onProgress?: (progress: number) => void,
): Promise<ExtractionResult> {
  const blob = new Blob([arrayBuffer], { type: "application/pdf" });
  const file = new File([blob], fileName, { type: "application/pdf" });
  const form = new FormData();
  form.append("file", file);
  const ocrAccurate =
    String(import.meta.env.VITE_OCR_ACCURATE ?? "")
      .toLowerCase()
      .trim() === "true";
  form.append("simpleocr_mode", ocrAccurate ? "accurate" : "fast");

  const OCR_HELP =
    "Start OCR on port 8100: pm2 start ecosystem.config.cjs (or: source ocr-env/bin/activate && python ocr-server.py). " +
    "Then restart Vite if you changed .env (OCR_PROXY_TARGET=http://127.0.0.1:8100).";

  let probeOk = false;
  for (let attempt = 0; attempt < 5 && !probeOk; attempt++) {
    const probeCtl = new AbortController();
    const probeTimer = setTimeout(() => probeCtl.abort(), 15_000);
    try {
      const probe = await fetch("/ocr-api/health", { signal: probeCtl.signal });
      clearTimeout(probeTimer);
      if (probe.ok) {
        probeOk = true;
        break;
      }
    } catch {
      clearTimeout(probeTimer);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }

  if (!probeOk) {
    console.warn("[OCR] Router not reachable — trying local OCR fallback");
    try {
      const docResult = await extractTextWithDocling(file, onProgress);
      return { text: docResult.text, tables: docResult.tables, pages: docResult.pages };
    } catch (doclingErr) {
      console.warn("[OCR] Local OCR fallback also not reachable:", doclingErr);
      throw new Error(`Scanned PDF needs OCR. ${OCR_HELP}`);
    }
  }

  onProgress?.(20);
  const ctl = new AbortController();
  const ocrFetchMs = Number(import.meta.env.VITE_OCR_FETCH_TIMEOUT_MS) || 600_000;
  const timeout = setTimeout(() => ctl.abort(), ocrFetchMs);
  try {
    const res = await fetch("/ocr-api/v1/ocr", { method: "POST", body: form, signal: ctl.signal });
    clearTimeout(timeout);
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`OCR error ${res.status}: ${errText}`);
    }
    onProgress?.(80);
    const data = await res.json();
    const result: ExtractionResult & { detected_script?: string; needs_translation?: boolean } = {
      text: data.text || "",
      tables: [],
      pages: data.pages || 1,
    };

    if (data.needs_translation && data.detected_script === "devanagari") {
      console.log("[OCR] Hindi text detected — requesting LLM translation for eligibility");
      result.text = await translateHindiToEnglish(result.text);
    }

    onProgress?.(100);
    return result;
  } catch (e) {
    clearTimeout(timeout);
    throw e;
  }
}

/**
 * Translates Hindi/Devanagari text to English using the deep LLM model.
 */
async function translateHindiToEnglish(text: string): Promise<string> {
  const chunk = text.slice(0, 30_000);
  try {
    const res = await llmChat({
      task: "analyze",
      messages: [
        {
          role: "system",
          content: "You are a professional Hindi-to-English translator for government tender documents. Translate accurately, preserving all technical terms, amounts, dates, and legal terminology. Output ONLY the English translation, no commentary.",
        },
        { role: "user", content: chunk },
      ],
      temperature: 0,
      max_tokens: 8192,
    });
    const data = await res.json();
    return data.choices?.[0]?.message?.content ?? text;
  } catch (e) {
    console.warn("[Translate] LLM translation failed, returning original text:", e);
    return text;
  }
}

/**
 * Renders a single PDF page to a JPEG base64 data-URI string.
 * Uses OffscreenCanvas when available (Web Workers), falls back to <canvas>.
 */
async function renderPdfPageToBase64(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNum: number,
  scale = 2,
  quality = 0.82,
): Promise<string> {
  const page = await pdf.getPage(pageNum);
  const viewport = page.getViewport({ scale });
  const w = Math.round(viewport.width);
  const h = Math.round(viewport.height);

  let canvas: HTMLCanvasElement | OffscreenCanvas;
  let ctx: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

  if (typeof OffscreenCanvas !== "undefined") {
    canvas = new OffscreenCanvas(w, h);
    ctx = canvas.getContext("2d");
  } else {
    const el = document.createElement("canvas");
    el.width = w;
    el.height = h;
    canvas = el;
    ctx = el.getContext("2d");
  }
  if (!ctx) throw new Error("Canvas 2D context unavailable");

  await page.render({ canvasContext: ctx as CanvasRenderingContext2D, viewport }).promise;

  if (canvas instanceof OffscreenCanvas) {
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality });
    const ab = await blob.arrayBuffer();
    const bytes = new Uint8Array(ab);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return btoa(binary);
  }
  const dataUrl = (canvas as HTMLCanvasElement).toDataURL("image/jpeg", quality);
  return dataUrl.replace(/^data:image\/jpeg;base64,/, "");
}

/**
 * OCR via Groq Vision API (Llama 4 Scout).
 * Renders PDF pages to JPEG, sends in batches of up to 5 images per request.
 */
async function ocrViaGroqVision(
  arrayBuffer: ArrayBuffer,
  fileName: string,
  onProgress?: (progress: number) => void,
): Promise<ExtractionResult> {
  const visionCfg = getGroqVisionConfig();
  if (!visionCfg) throw new Error("Groq API key not configured for Vision OCR");

  const tOcr = typeof performance !== "undefined" ? performance.now() : 0;
  onProgress?.(5);

  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const totalPages = pdf.numPages;
  const batchSize = Math.min(
    5,
    Math.max(1, Number(import.meta.env.VITE_GROQ_OCR_BATCH_SIZE) || 5),
  );
  const allText: string[] = [];

  console.info(`[GroqVision] Starting OCR: "${fileName}" ${totalPages} pages, batch=${batchSize}`);

  for (let batchStart = 1; batchStart <= totalPages; batchStart += batchSize) {
    const batchEnd = Math.min(batchStart + batchSize - 1, totalPages);
    const imageContents: { type: "image_url"; image_url: { url: string } }[] = [];

    for (let p = batchStart; p <= batchEnd; p++) {
      const b64 = await renderPdfPageToBase64(pdf, p);
      imageContents.push({
        type: "image_url",
        image_url: { url: `data:image/jpeg;base64,${b64}` },
      });
    }

    const pageRange = batchStart === batchEnd
      ? `page ${batchStart}`
      : `pages ${batchStart}-${batchEnd}`;

    const messages = [
      {
        role: "user" as const,
        content: [
          {
            type: "text" as const,
            text: `Extract ALL text faithfully from these document ${pageRange} images. Preserve structure, headings, tables, numbers, and dates. Output plain text only — no commentary, no markdown fences.`,
          },
          ...imageContents,
        ],
      },
    ];

    const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${visionCfg.apiKey}`,
      },
      body: JSON.stringify({
        model: visionCfg.model,
        messages,
        temperature: 0,
        max_tokens: 8192,
      }),
    });

    if (res.status === 429) {
      const errText = await res.text();
      const wait = errText.match(/try again in ([\d.]+)s/i);
      const ms = wait ? Math.ceil(parseFloat(wait[1]) * 1000) + 500 : 6000;
      console.warn(`[GroqVision] Rate limited on ${pageRange}, waiting ${ms}ms`);
      await new Promise((r) => setTimeout(r, ms));
      batchStart -= batchSize; // retry this batch
      continue;
    }

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Groq Vision OCR error (${res.status}) on ${pageRange}: ${errText}`);
    }

    const data = await res.json();
    const text = data.choices?.[0]?.message?.content ?? "";
    allText.push(text);

    const pct = Math.round((batchEnd / totalPages) * 90) + 5;
    onProgress?.(Math.min(95, pct));
  }

  const fullText = allText.join("\n\n");
  onProgress?.(100);

  if (typeof performance !== "undefined") {
    tenderPerf("extract:groq-vision", performance.now() - tOcr, `"${fileName}" ${totalPages}p ${fullText.length}ch`);
  }
  console.info(`[GroqVision] Done: "${fileName}" ${totalPages} pages → ${fullText.length} chars`);

  return { text: fullText, pages: totalPages };
}

/** Returns the configured OCR provider for scanned PDFs. */
function getOcrProvider(): "groq" | "local" | "auto" {
  const v = (import.meta.env.VITE_OCR_PROVIDER ?? "").toString().toLowerCase().trim();
  if (v === "groq" || v === "local") return v;
  return "auto";
}

/**
 * Extracts document text from binary data with intelligent routing:
 * - PDFs: Detect if scanned vs text. Route to OCR server (Apple Vision / Surya) or pdfjs.
 * - DOCX/DOC/XLSX: Use existing extractors.
 */
export async function extractDocumentTextFromBuffer(
  arrayBuffer: ArrayBuffer,
  fileName: string,
  onProgress?: (progress: number) => void
): Promise<ExtractionResult> {
  const tExtract = typeof performance !== "undefined" ? performance.now() : 0;
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  
  // ═══════════════════════════════════════════════════
  // PDF: Try Docling first, then fallback to pdfjs
  // ═══════════════════════════════════════════════════
  if (ext === "pdf") {
    onProgress?.(5);
    // ⚠ CRITICAL: pdfjsLib.getDocument transfers (detaches) the ArrayBuffer.
    // We must pass a clone (slice) to isPdfScanned so the original remains usable.
    const scanned = await isPdfScanned(arrayBuffer.slice(0));
    
    // ═══════════════════════════════════════════════════
    // PATH A: SCANNED / IMAGE-BASED → OCR (Groq Vision / local / auto)
    // ═══════════════════════════════════════════════════
    if (scanned) {
      const ocrProv = getOcrProvider();
      console.log(`[Router] Detect scanned PDF: "${fileName}" → OCR provider="${ocrProv}"`);

      const tryGroqVision = async (): Promise<ExtractionResult> => {
        onProgress?.(10);
        const result = await ocrViaGroqVision(arrayBuffer.slice(0), fileName, (p) => {
          onProgress?.(10 + Math.round(p * 0.8));
        });
        onProgress?.(100);
        logExtractDone(fileName, tExtract, result, "pdf-groq-vision");
        return result;
      };

      const tryLocalOcr = async (): Promise<ExtractionResult> => {
        onProgress?.(10);
        const result = await ocrViaRouter(arrayBuffer.slice(0), fileName, (p) => {
          onProgress?.(10 + Math.round(p * 0.8));
        });
        onProgress?.(100);
        logExtractDone(fileName, tExtract, result, "pdf-ocr-local");
        return result;
      };

      try {
        if (ocrProv === "groq") {
          return await tryGroqVision();
        }
        if (ocrProv === "local") {
          return await tryLocalOcr();
        }
        // "auto": try Groq Vision first, fall back to local OCR
        try {
          return await tryGroqVision();
        } catch (groqErr) {
          console.warn("[Router] Groq Vision OCR failed, falling back to local OCR:", groqErr);
          return await tryLocalOcr();
        }
      } catch (ocrErr: unknown) {
        console.warn("[Router] OCR failed:", ocrErr);
        throw ocrErr instanceof Error ? ocrErr : new Error(String(ocrErr));
      }
    } else {
      console.log(`[Router] Detect text-based PDF: "${fileName}" → Routing to pdfjs Extraction`);
    }
    
    // ═══════════════════════════════════════════════════
    // PATH B: TEXT-BASED or OCR FALLBACK → Use pdfjs
    // ═══════════════════════════════════════════════════
    try {
      onProgress?.(20);
      const text = await extractPdfFromArrayBuffer(arrayBuffer);
      onProgress?.(100);
      
      if (text.trim().length > 50) {
        const out: ExtractionResult = { text };
        logExtractDone(fileName, tExtract, out, "pdf-text");
        return out;
      }
      throw new Error('Insufficient text extracted via pdfjs');
    } catch (pdfjsErr: any) {
      console.error('[Router] Standard extraction also failed:', pdfjsErr);
      if (scanned) {
        throw new Error(
          `"${fileName}" is a scanned/image-based PDF. ` +
            "Start OCR on port 8100: pm2 start ecosystem.config.cjs — then restart Vite."
        );
      }
      throw new Error(
        `Failed to extract text from "${fileName}". ` +
          "The document may be empty, password-protected, or image-only. " +
          "For scans, run: pm2 start ecosystem.config.cjs (OCR on :8100)."
      );
    }
  }
  
  // ═══════════════════════════════════════════════════
  // DOCX: Use mammoth
  // ═══════════════════════════════════════════════════
  if (ext === "docx") {
    try {
      const result = await mammoth.extractRawText({ arrayBuffer });
      onProgress?.(100);
      
      if (!result.value?.trim()) {
        throw new Error('mammoth returned empty text');
      }
      
      console.log(`✓ mammoth extracted ${result.value.length} chars from ${fileName}`);
      const out: ExtractionResult = { text: result.value };
      logExtractDone(fileName, tExtract, out, "docx");
      return out;
    } catch (err) {
      console.error('❌ mammoth failed for', fileName, err);
      throw new Error(`Failed to extract text from DOCX "${fileName}": ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
  
  // ═══════════════════════════════════════════════════
  // DOC (legacy): Binary extraction with fallback
  // ═══════════════════════════════════════════════════
  if (ext === "doc") {
    try {
      onProgress?.(30);
      const text = await extractDocBinaryText(arrayBuffer);
      onProgress?.(100);
      
      console.log(`✓ extractDocBinaryText extracted ${text.length} chars from ${fileName}`);
      const out: ExtractionResult = { text };
      logExtractDone(fileName, tExtract, out, "doc");
      return out;
    } catch (err) {
      console.error('❌ extractDocBinaryText failed for', fileName, err);
      throw new Error(`Failed to extract text from DOC "${fileName}": ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
  
  // ═══════════════════════════════════════════════════
  // XLSX/XLS: Use xlsx library
  // ═══════════════════════════════════════════════════
  if (ext === "xlsx" || ext === "xls") {
    try {
      onProgress?.(30);
      const workbook = XLSX.read(arrayBuffer, { type: "array" });
      const parts: string[] = [];
      
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;
        
        const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false, strip: true });
        if (csv.trim()) {
          parts.push(`Sheet: ${sheetName}\n${csv}`);
        }
      }
      
      onProgress?.(100);
      
      if (!parts.length) {
        throw new Error('No readable sheets found');
      }
      
      const result = parts.join("\n\n");
      console.log(`✓ xlsx extracted ${result.length} chars from ${fileName} (${workbook.SheetNames.length} sheets)`);
      const out: ExtractionResult = { text: result };
      logExtractDone(fileName, tExtract, out, "xlsx");
      return out;
    } catch (err) {
      console.error('❌ xlsx extraction failed for', fileName, err);
      throw new Error(`Failed to extract text from Excel "${fileName}": ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
  
  // ═══════════════════════════════════════════════════
  // Unsupported format
  // ═══════════════════════════════════════════════════
  throw new Error(`UNSUPPORTED_TYPE:${ext.toUpperCase()}`);
}

function logExtractDone(fileName: string, startMs: number, result: ExtractionResult, kind: string): void {
  if (typeof performance === "undefined") return;
  const ms = performance.now() - startMs;
  const chars = result.text?.length ?? 0;
  const pg = result.pages != null ? String(result.pages) : "—";
  tenderPerf(`extract:${kind}`, ms, `"${fileName}" ${chars}ch pages=${pg}`);
}

/**
 * Dispatcher — picks the right extractor based on file extension.
 * Supports PDF (.pdf), Word (.docx, .doc), and Excel (.xls, .xlsx).
 */
export async function extractDocumentText(url: string, fileName: string): Promise<string> {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return extractPdfText(url);
  if (ext === "docx") return extractDocxText(url);
  if (ext === "doc") {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch document: ${response.statusText}`);
    const arrayBuffer = await response.arrayBuffer();
    return extractDocBinaryText(arrayBuffer);
  }
  if (ext === "xls" || ext === "xlsx") return extractExcelText(url);
  throw new Error(`UNSUPPORTED_TYPE:${ext.toUpperCase()}`);
}

export interface ExtractedTenderFields {
  title: string;
  reference_no: string;
  description: string;
  authority_name: string;
  authority_type: string;
  state: string;
  district: string;
  estimated_value: string;
  emd_amount: string;
  tender_fee: string;
  published_date: string;
  bid_end_date: string;
  eligibility_criteria: string;
  required_turnover: string;
  required_experience_years: string;
}

/** Quick keyword/signal score for Indian / generic procurement documents (no LLM). */
function tenderDocHeuristicScore(text: string): number {
  const t = text.toLowerCase();
  const patterns: RegExp[] = [
    /\btender\b/,
    /\bn\.?\s*i\.?\s*t\.?\b/,
    /\brfp\b|\brfq\b/,
    /\bemd\b|earnest\s+money/,
    /e[\s-]tender|e[\s-]?procurement/,
    /\bgem\b|government\s+e\s+marketplace|govt\.?\s+e[\s-]?market/,
    /invitation\s+to\s+bid|notice\s+inviting\s+tender/,
    /technical\s+bid|financial\s+bid/,
    /bid\s+submission|bid\s+opening|pre\s*bid/,
    /eligibility\s+criteria|pre[\s-]?qualification/,
    /\bboq\b|bill\s+of\s+quantities|schedule\s+of\s+quantities/,
    /scope\s+of\s+work|works?\s+contract/,
    /\bcpwd\b/,
    /department|ministry|municipal|corporation|authority/,
  ];
  let hits = 0;
  for (const p of patterns) {
    if (p.test(t)) hits++;
  }
  return hits;
}

export interface TenderPrecheckResult {
  ok: boolean;
  /** Shown when ok is false (or as context in UI). */
  message: string;
}

/**
 * Before expensive extract/summarize calls: detect obvious non-tender uploads (random PDFs, etc.).
 * Uses heuristics first, then a small LLM classify when uncertain (task: `classify` in llmClient).
 */
export async function preCheckTenderDocument(mainDocumentText: string): Promise<TenderPrecheckResult> {
  const collapsed = mainDocumentText.replace(/\s+/g, " ").trim();
  if (collapsed.length < 100) {
    return {
      ok: false,
      message:
        "Very little text was read from the main file. It may be blank, scanned without OCR, encrypted, or not a document we can parse. Try a different tender PDF or Word file.",
    };
  }

  const score = tenderDocHeuristicScore(collapsed);
  if (score >= 4) {
    return { ok: true, message: "" };
  }

  const excerpt = collapsed.slice(0, 4000);

  try {
    const response = await llmChat({
      task: "classify",
      temperature: 0,
      max_tokens: 120,
      messages: [
        {
          role: "system",
          content:
            'Reply with ONLY one JSON object (no markdown). Shape: {"is_tender_document": boolean, "confidence": number between 0 and 1}. ' +
            "A tender document is a government or commercial invitation to bid, RFP, RFQ, NIT, e-tender, procurement notice, bid document, or similar. " +
            "It is NOT a personal letter, novel, homework, unrelated article, standalone invoice/receipt, resume, or random file.",
        },
        {
          role: "user",
          content: `Does this excerpt come from a tender, bid, or procurement document?\n\nTEXT:\n${excerpt}`,
        },
      ],
    });

    if (!response.ok) {
      const err = await response.text();
      console.warn("[TenderPrecheck] LLM error:", err);
      throw new Error(err);
    }

    const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = data.choices?.[0]?.message?.content || "";
    const cleaned = cleanJsonResponse(raw);
    let parsed: { is_tender_document?: boolean; confidence?: number };
    try {
      parsed = JSON.parse(cleaned) as { is_tender_document?: boolean; confidence?: number };
    } catch {
      console.warn("[TenderPrecheck] JSON parse failed, raw:", raw.slice(0, 200));
      throw new Error("parse");
    }

    const conf = typeof parsed.confidence === "number" && !Number.isNaN(parsed.confidence) ? parsed.confidence : 0;
    if (parsed.is_tender_document === false) {
      return {
        ok: false,
        message:
          "This file does not look like a tender, bid, or procurement document (for example, it may be a letter, article, or unrelated PDF). Upload the correct tender file, or continue only if you are sure.",
      };
    }
    if (parsed.is_tender_document === true || conf >= 0.55) {
      return { ok: true, message: "" };
    }

    return {
      ok: false,
      message:
        "This file does not look like a tender, bid, or procurement document (for example, it may be a letter, article, or unrelated PDF). Upload the correct tender file, or continue only if you are sure.",
    };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg === "GROQ_KEY_MISSING" || /GROQ_KEY_MISSING/i.test(msg)) {
      // No cloud key: lenient heuristic-only path
      if (score >= 2) return { ok: true, message: "" };
      return {
        ok: false,
        message:
          "We could not verify the document type (LLM not configured). The text also does not look like a typical tender. Add VITE_GROQ_API_KEY or use Ollama, or upload a clearer tender file.",
      };
    }

    // LLM failed: do not block if heuristics are borderline-strong
    if (score >= 3) return { ok: true, message: "" };

    return {
      ok: false,
      message:
        "This file may not be a tender or bid document. Upload the correct NIT / tender PDF or Word file, or try “Analyze anyway” if you are certain.",
    };
  }
}

/**
 * Uses Groq AI to extract all structured tender fields from raw document text.
 */
export async function extractTenderFields(
  text: string
): Promise<ExtractedTenderFields> {
  const extractCfg = getLLMConfig("extract"); // throw if provider config missing

  // Groq TPM: cap input + max_tokens. Ollama can use larger defaults.
  const extractMaxTok = (() => {
    if (extractCfg.provider === "groq") {
      const g = Number(import.meta.env.VITE_GROQ_EXTRACT_MAX_TOKENS);
      if (Number.isFinite(g) && g > 0) return Math.floor(g);
      const envN = Number(import.meta.env.VITE_EXTRACT_MAX_TOKENS);
      if (Number.isFinite(envN) && envN > 0) return Math.min(Math.floor(envN), 2500);
      return 2000;
    }
    const envN = Number(import.meta.env.VITE_EXTRACT_MAX_TOKENS);
    if (Number.isFinite(envN) && envN > 0) return Math.floor(envN);
    return 8192;
  })();

  const limitHead = extractCfg.provider === "groq" ? 5500 : 9000;
  const limitTail = extractCfg.provider === "groq" ? 3500 : 4000;
  let truncated = text;

  if (text.length > limitHead + limitTail) {
    truncated =
      text.slice(0, limitHead) +
      "\n\n[... content truncated for processing ...]\n\n" +
      text.slice(-limitTail);
  }

  const systemPrompt =
    "You extract structured data from tender documents. Reply with ONLY a single valid JSON object. " +
    "No markdown fences, no commentary, no reasoning text before or after the JSON.";

  const userPrompt = `Extract the following tender details from the text below.
If a value is not explicitly found, use an empty string.

TEXT:
${truncated}

Output MUST be one JSON object with these string fields:
title, reference_no, description, authority_name, authority_type, state, district,
estimated_value, emd_amount, tender_fee, published_date, bid_end_date,
eligibility_criteria, required_turnover, required_experience_years

IMPORTANT for eligibility_criteria: Extract ALL eligibility requirements found in the document as a comprehensive string. Include:
- Entity type requirements (company/LLP/partnership, years of existence)
- Registration requirements (GST, PAN, MSME)
- Financial requirements (turnover with exact amounts and years, net worth)
- Experience requirements (past project values, types, quantities)
- Certification requirements (ISO standards with numbers, BIS, etc.)
- OEM/manufacturer requirements (authorization, manufacturing capacity)
- Tax compliance (ITR years, GST returns)
- Blacklisting declarations
- Any other eligibility conditions
Separate each criterion with " | " delimiter.

For required_turnover: extract the exact numeric amount in INR (e.g. "250000000" for 25 Crore).
For required_experience_years: extract the numeric years (e.g. "5").

Example shape (fill with real values or ""):
{"title":"","reference_no":"","description":"","authority_name":"","authority_type":"","state":"","district":"","estimated_value":"","emd_amount":"","tender_fee":"","published_date":"","bid_end_date":"","eligibility_criteria":"","required_turnover":"","required_experience_years":""}`;

  console.log(
    `[AI Extraction] provider=${extractCfg.provider} sending ${truncated.length} chars, max_tokens=${extractMaxTok}`,
  );

  const runOnce = async (messages: { role: "user" | "assistant" | "system"; content: string }[]) => {
    const response = await llmChat({
      messages,
      temperature: 0,
      max_tokens: extractMaxTok,
      task: "extract",
    });

    if (!response.ok) {
      const err = await response.text();
      console.error("[AI Extraction] LLM API error:", err);
      throw new Error(`LLM API error (fields): ${err}`);
    }

    const data = await response.json();
    const raw: string = data.choices?.[0]?.message?.content || "";
    const finishReason = data.choices?.[0]?.finish_reason || "unknown";

    console.log(`[AI Extraction] Finish Reason: ${finishReason}`);

    if (!raw.trim()) {
      console.error("[AI Extraction] LLM returned empty response. Finish reason:", finishReason);
      throw new Error(
        "AI returned an empty response. Try again or edit fields manually.",
      );
    }

    return raw;
  };

  let raw = await runOnce([
    { role: "system", content: systemPrompt },
    { role: "user", content: userPrompt },
  ]);

  const parseFields = (r: string): ExtractedTenderFields | null => {
    const cleaned = cleanJsonResponse(r);
    try {
      return JSON.parse(cleaned) as ExtractedTenderFields;
    } catch {
      const balanced = extractFirstBalancedJsonObject(cleanJsonResponse(r));
      if (!balanced) return null;
      try {
        return JSON.parse(repairJsonStrings(balanced)) as ExtractedTenderFields;
      } catch {
        return null;
      }
    }
  };

  let parsed = parseFields(raw);
  if (!parsed) {
    console.warn("[AI Extraction] First parse failed, retrying with minimal JSON-only prompt...");
    const retryUser = `Output ONLY valid JSON (no markdown). Keys: title, reference_no, description, authority_name, authority_type, state, district, estimated_value, emd_amount, tender_fee, published_date, bid_end_date, eligibility_criteria, required_turnover, required_experience_years. Unknown values: "".

TEXT:
${truncated.slice(0, 12000)}`;
    raw = await runOnce([
      { role: "system", content: systemPrompt },
      { role: "user", content: retryUser },
    ]);
    parsed = parseFields(raw);
  }

  if (!parsed) {
    console.error("AI JSON Parse Error. Raw Output:", raw);
    throw new Error(
      "Failed to parse tender fields from AI. Try again, or fill fields manually. " +
        "If you use a local thinking model, ensure max output is not truncated.",
    );
  }

  return parsed;
}

/**
 * Finds the first top-level JSON object `{ ... }` with correct brace depth (strings-aware).
 */
function extractFirstBalancedJsonObject(s: string): string | null {
  const start = s.indexOf("{");
  if (start === -1) return null;
  let depth = 0;
  let inString = false;
  let escape = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (inString) {
      if (c === "\\") escape = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') {
      inString = true;
      continue;
    }
    if (c === "{") depth++;
    else if (c === "}") {
      depth--;
      if (depth === 0) return s.slice(start, i + 1);
    }
  }
  return null;
}

/**
 * Robustly cleans AI-generated JSON strings by stripping markdown,
 * comments, and fixing trailing commas.
 */
function stripThinkBlocks(raw: string): string {
  let s = raw.trim();
  s = s.replace(/<redacted_thinking>[\s\S]*?<\/redacted_thinking>/gi, "");
  s = s.replace(/^[\s\S]*?<\/redacted_thinking>\s*/i, "");
  return s.trim();
}

function cleanJsonResponse(raw: string): string {
  let cleaned = stripThinkBlocks(raw.trim());

  // 0b. Drop leading "Here is the JSON:" style noise before first {
  const firstBrace = cleaned.indexOf("{");
  if (firstBrace > 0) cleaned = cleaned.slice(firstBrace);

  // 1. Strip markdown code flags
  cleaned = cleaned.replace(/```json/gi, "").replace(/```/g, "");

  // 2. Strip comments (single line // and multi-line /* */)
  cleaned = cleaned.replace(/\/\*[\s\S]*?\*\/|([^:]|^)\/\/.*$/gm, "");

  // 3. Robustly find the JSON object block (first { to last })
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  
  if (start === -1 || end === -1) {
    console.warn("[JSON Clean] No braces found in raw output:", raw);
    return cleaned; // Fallback to raw (likely to fail parse but let caller handle)
  }

  cleaned = cleaned.substring(start, end + 1);

  // Fix trailing commas: [1,2,] -> [1,2] and {"a":1,} -> {"a":1}
  cleaned = cleaned.replace(/,\s*([\}\]])/g, "$1");

  // Fix unquoted 'unknown' primitives created by hallucinating LLMs
  // e.g. "pass": unknown -> "pass": "unknown"
  cleaned = cleaned.replace(/"pass"\s*:\s*unknown\b/gi, '"pass": "unknown"');

  // Fix unescaped newlines inside string values (common LLM output error)
  cleaned = repairJsonStrings(cleaned);

  return cleaned;
}

/**
 * Replaces literal newlines inside JSON string values with spaces so JSON.parse can succeed.
 * Walks the string and when inside a double-quoted value, replaces newlines/tabs with space.
 */
function repairJsonStrings(json: string): string {
  let out = "";
  let i = 0;
  let inString = false;
  let escape = false;

  while (i < json.length) {
    const c = json[i];
    if (escape) {
      out += c;
      escape = false;
      i++;
      continue;
    }
    if (c === "\\" && inString) {
      out += c;
      escape = true;
      i++;
      continue;
    }
    if (!inString) {
      out += c;
      if (c === '"') inString = true;
      i++;
      continue;
    }
    if (c === '"') {
      out += c;
      inString = false;
      i++;
      continue;
    }
    if (c === "\n" || c === "\r" || c === "\t") {
      out += c === "\t" ? " " : " ";
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

export interface SummarySection {
  title: string;
  content: string;
}

export interface TenderSummary {
  sections: SummarySection[];
  raw: string;
}

/**
 * Sends extracted text to the configured LLM (Groq or Ollama) and returns a structured tender summary.
 */
export async function summarizeDocument(
  text: string,
  fileName: string
): Promise<TenderSummary> {
  const sumCfg = getLLMConfig("summarize"); // per-task routing: Groq vs Ollama
  const tSum = typeof performance !== "undefined" ? performance.now() : 0;

  // Groq on-demand tiers enforce a low TPM budget (input + max_tokens). Keep requests small.
  // Ollama can use larger windows locally.
  const limitHead = sumCfg.provider === "groq" ? 7000 : 12000;
  const limitTail = sumCfg.provider === "groq" ? 4000 : 6000;
  let truncated = text;
  
  if (text.length > (limitHead + limitTail)) {
    truncated = text.slice(0, limitHead) + 
                "\n\n[... content truncated for processing ...]\n\n" + 
                text.slice(-limitTail);
  }

  const prompt = `You are a senior Indian government procurement analyst. Analyze the following tender document and produce a comprehensive, structured "Tender Anatomy Audit Report". Extract EVERY detail — do not summarize briefly, extract deeply.

Document: "${fileName}"

TEXT:
${truncated}

Provide a JSON object with "sections" array. Each section has "title" (string) and "content" (string, use \\n for line breaks, use bullet • prefix for lists).
You MUST include ALL of the following sections. If information for a section is not found, state "Not specified in document".

REQUIRED SECTIONS (in this order):

1. "Tender Synopsis" — Full structured synopsis with ALL of these fields (one per line, format "LABEL: value"):
   TENDER NAME, DEPARTMENT, MINISTRY / AUTHORITY, REFERENCE NUMBER, TENDER TYPE (Open/Limited/Single), MODE (Online/Offline/e-Procurement), PROJECT TITLE, ISSUE DATE, EMD VALUE, TENDER FEE, ESTIMATED VALUE, COMPLETION PERIOD / DELIVERY TIMELINE, EVALUATION METHOD (L1/QCBS/etc), BID STRUCTURE (Technical+Financial/Single/etc), WEBSITE, OFFICIAL CONTACT

2. "Key Dates" — ALL dates found, format "Event — Date/Time" per line. Include: published date, document sale start/end, pre-bid meeting, bid submission deadline, technical bid opening, financial bid opening, any other dates.

3. "Scope of Work" — Detailed deliverables, quantities, locations, warranty terms, support obligations. Be comprehensive — list every item/service required.

4. "Technical Specifications" — Hardware/software specs, standards, quality requirements, make/model requirements, certifications required for products. List each spec as a bullet point.

5. "Eligibility — Bidder Requirements" — ALL bidder eligibility criteria found. Structure as:
   LEGAL ENTITY: (type of entity required, years of existence)
   REGISTRATIONS: (GST, PAN, MSME, etc.)
   TURNOVER: (minimum turnover, which financial years)
   NET WORTH: (requirement if any)
   EXPERIENCE: (past project value, type of work, number of projects)
   TAX COMPLIANCE: (ITR, GST returns, which years)
   UNDERTAKINGS: (blacklisting declarations, product conditions)
   OTHER: (any additional bidder requirements)

6. "Eligibility — OEM / Manufacturer Requirements" — If the tender requires OEM participation or authorization:
   MANUFACTURING CAPABILITY: (volume, capacity)
   CERTIFICATIONS: (ISO, BIS, etc. with specific standard numbers)
   FACTORY LICENSE: (requirements)
   NON-BLACKLISTING: (declaration requirements)
   LOCAL SUPPORT: (spare parts, warehousing, service centers)
   AUTHORIZATION: (MAF/dealer authorization requirements)
   If no OEM requirements found, state "No separate OEM eligibility specified".

7. "Eligibility — Financial Requirements" — Detailed financial criteria:
   List each financial requirement as a bullet with exact amounts, periods, and thresholds.

8. "Eligibility — Technical & Experience" — Experience and technical capability requirements:
   List each requirement as a bullet with exact values (years, project values, quantities).

9. "Financials & Fees" — All financial details: EMD amount, tender fee, processing fee, performance security (% or amount), any other deposits or fees.

10. "Strategic Observations" — 3-5 key strategic insights for a bidder, e.g.:
    - Entry barriers (high EMD, strict experience)
    - Dependencies (OEM tie-ups, local presence)
    - Critical differentiators
    - Timeline risks
    - Pricing strategy implications (L1 vs QCBS)

Respond with ONLY the JSON object. No markdown fences, no commentary.
Example format:
{"sections":[{"title":"Tender Synopsis","content":"TENDER NAME: ...\\nDEPARTMENT: ..."},{"title":"Key Dates","content":"..."}]}`;


    const summarizeMaxTok = (() => {
      if (sumCfg.provider === "groq") {
        const g = Number(import.meta.env.VITE_GROQ_SUMMARIZE_MAX_TOKENS);
        if (Number.isFinite(g) && g > 0) return Math.floor(g);
        return 3072;
      }
      const n = Number(import.meta.env.VITE_OLLAMA_SUMMARIZE_MAX_TOKENS);
      if (Number.isFinite(n) && n > 0) return Math.floor(n);
      return 4096;
    })();

    const response = await llmChat({
    messages: [
      {
        role: "system",
        content: "You are a senior Indian government procurement analyst. You always respond with ONLY valid JSON — no markdown fences, no commentary, no text before or after the JSON object. Every response must be a single JSON object.",
      },
      { role: "user", content: prompt },
    ],
    temperature: 0,
    max_tokens: summarizeMaxTok,
    task: "summarize",
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`LLM API error: ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";
  const cleaned = cleanJsonResponse(raw);

  // 3. Try full JSON parse first
  try {
    const parsed = JSON.parse(cleaned) as TenderSummary;
    if (parsed.sections?.length) {
      const out = { ...parsed, raw };
      tenderPerf("summarize", performance.now() - tSum, `"${fileName}" in=${truncated.length}ch sec=${out.sections.length}`);
      return out;
    }
  } catch { /* fall through */ }

  // 4. Fallback: brace-balanced extraction per section object
  {
    const sections: { title: string; content: string }[] = [];
    const titlePattern = /"title"\s*:\s*"/g;
    let match: RegExpExecArray | null;
    while ((match = titlePattern.exec(cleaned)) !== null) {
      const objStart = cleaned.lastIndexOf("{", match.index);
      if (objStart === -1) continue;
      let depth = 0;
      let end = -1;
      for (let i = objStart; i < cleaned.length; i++) {
        if (cleaned[i] === "{") depth++;
        else if (cleaned[i] === "}") {
          depth--;
          if (depth === 0) { end = i; break; }
        }
      }
      if (end === -1) continue;
      const objStr = cleaned.slice(objStart, end + 1);
      try {
        const obj = JSON.parse(repairJsonStrings(objStr)) as { title?: string; content?: string };
        if (obj.title && typeof obj.content === "string") {
          sections.push({ title: obj.title, content: obj.content });
        }
      } catch {
        const tMatch = objStr.match(/"title"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        const cMatch = objStr.match(/"content"\s*:\s*"((?:[^"\\]|\\.)*)"/);
        if (tMatch && cMatch) {
          sections.push({
            title: tMatch[1].replace(/\\"/g, '"'),
            content: cMatch[1].replace(/\\n/g, "\n").replace(/\\"/g, '"'),
          });
        }
      }
    }
    if (sections.length > 0) {
      const out = { raw, sections };
      tenderPerf("summarize", performance.now() - tSum, `"${fileName}" in=${truncated.length}ch (brace-balanced fallback, ${sections.length} sections)`);
      return out;
    }
  }

  // 5. Last resort: show cleaned text in a single card
  const out = {
    raw,
    sections: [{ title: "Summary", content: cleaned || raw }],
  };
  tenderPerf("summarize", performance.now() - tSum, `"${fileName}" in=${truncated.length}ch (fallback card)`);
  return out;
}
/**
 * Summarizes a company document (MOA, PAN, MSME cert, etc.) as a free-form
 * text — no fixed sections, just a comprehensive summary of the whole document.
 * Stored as a single section so it stays compatible with the eligibility check prompt.
 */
export async function summarizeCompanyDocument(
  text: string,
  fileName: string
): Promise<TenderSummary> {
  getLLMConfig("summarize"); // same task routing as package summary

  // Truncate very long documents to avoid token limits
  const truncated = text.length > 12000 ? text.slice(0, 12000) + "\n\n[Document truncated for summary]" : text;

  const prompt = `You are an expert document analyst. Summarize the following company document comprehensively.

Document: "${fileName}"

TEXT:
${truncated}

Write a thorough, free-form summary (150–300 words) that captures:
- What type of document this is
- All key facts, numbers, dates, names, registration numbers, amounts, categories, and any other important details found in the document
- Any conditions, validities, or limitations mentioned

Respond ONLY with a JSON object in this exact format (no markdown, no extra text):
{ "sections": [{ "title": "Document Summary", "content": "your full summary here" }] }`;

  const response = await llmChat({
    messages: [{ role: "user", content: prompt }],
    temperature: 0,
    max_tokens: 1024,
    task: "summarize",
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`LLM API error: ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";

  const cleaned = cleanJsonResponse(raw);

  try {
    const parsed = JSON.parse(cleaned) as TenderSummary;
    if (parsed.sections?.length) return { ...parsed, raw };
  } catch { /* fall through */ }

  // Fallback: wrap raw text in a single section
  return {
    raw,
    sections: [{ title: "Document Summary", content: cleaned || raw }],
  };
}

/* ── AI Eligibility Check ──────────────────────────────────────── */

export interface EligibilityCheck {
  criterion: string;       // e.g. "Annual Turnover"
  required: string;        // e.g. "≥ ₹50 Lakhs"
  yours: string;           // e.g. "₹75 Lakhs"
  pass: boolean | "unknown";
  note?: string;           // optional short explanation
}

export interface EligibilityResult {
  verdict: "eligible" | "partial" | "not-eligible" | "unknown";
  summary: string;         // 1–2 sentence overall assessment
  checks: EligibilityCheck[];
}

const ELIGIBILITY_SECTION_CONTENT_MAX = 4000;
const ELIGIBILITY_SUMMARIES_BLOCK_MAX = 24000;
const ELIGIBILITY_RAW_SNIPPET_MAX = 20000;

function getEligibilityRawSnippetMax(): number {
  const v = import.meta.env.VITE_ELIGIBILITY_RAW_MAX;
  if (v !== undefined && String(v).trim() !== "") {
    const n = Number(v);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
  }
  try {
    if (getLLMConfig("eligibility").provider === "ollama") return 14000;
  } catch {
    // fall through
  }
  return ELIGIBILITY_RAW_SNIPPET_MAX;
}

function buildCappedSummariesBlock(
  tenderSummaries: { fileName: string; sections: SummarySection[] }[],
): string {
  const ELIGIBILITY_PRIORITY = [
    "Eligibility — Financial",
    "Eligibility — Legal & Compliance",
    "Eligibility — Technical",
    "Eligibility & Requirements",
  ];
  const blocks = tenderSummaries.map((s) => {
    const sorted = [
      ...s.sections.filter((sec) => ELIGIBILITY_PRIORITY.includes(sec.title)),
      ...s.sections.filter((sec) => !ELIGIBILITY_PRIORITY.includes(sec.title)),
    ];
    const sectionLines = sorted.map((sec) => {
      let c = sec.content;
      if (c.length > ELIGIBILITY_SECTION_CONTENT_MAX) {
        c = c.slice(0, ELIGIBILITY_SECTION_CONTENT_MAX) + "\n[…trimmed for eligibility prompt size]";
      }
      return `[${sec.title}]\n${c}`;
    });
    return `--- Document Summary: ${s.fileName} ---\n` + sectionLines.join("\n\n");
  });
  let out = blocks.join("\n\n");
  if (out.length > ELIGIBILITY_SUMMARIES_BLOCK_MAX) {
    out =
      out.slice(0, ELIGIBILITY_SUMMARIES_BLOCK_MAX) +
      "\n\n[CORE ANALYSIS truncated: first " +
      ELIGIBILITY_SUMMARIES_BLOCK_MAX +
      " chars kept; eligibility sections are ordered first per document.]";
  }
  return out;
}

/**
 * Uses Groq to compare a company profile against all summarized tender
 * documents and returns a structured eligibility assessment.
 *
 * @param tenderSummaries  Array of {fileName, sections} from already-summarized docs
 * @param company          Company profile object from the company_profile table
 * @param tenderTitle      Optional tender title for context
 */
export async function checkTenderEligibility(
  rawTenderText: string,
  tenderSummaries: { fileName: string; sections: SummarySection[] }[],
  company: Record<string, unknown>,
  tenderTitle?: string,
  companyDocSummaries?: { fileName: string; sections: SummarySection[] }[]
): Promise<EligibilityResult> {
  const eligCfg = getLLMConfig("eligibility"); // per-task: Ollama for privacy in hybrid mode

  if (!tenderSummaries.length) {
    throw new Error("NO_SUMMARIES");
  }

  const summariesBlock = buildCappedSummariesBlock(tenderSummaries);

  // Include raw text for deep evidence (capped — large prompts slow local Ollama heavily)
  const rawCap = getEligibilityRawSnippetMax();
  const rawBlock = rawTenderText.length > rawCap
    ? rawTenderText.slice(0, rawCap) + "\n\n[Raw text truncated...]"
    : rawTenderText;

  const tenderBlock = `
CORE ANALYSIS:
${summariesBlock}

FULL DOCUMENT TEXT (FOR EVIDENCE):
${rawBlock}
`.trim();

  // Build a readable company profile block
  const companyBlock = `
Company Name: ${company.company_name || "N/A"}
Registration No: ${company.registration_no || "Not provided"}
Registration Type: ${company.registration_type || "N/A"}
PAN No: ${company.pan_no || "Not provided (check company documents)"}
GST No: ${company.gst_no || "Not provided (check company documents)"}
MSME Registered: ${company.msme_registered ? `Yes (${company.msme_category || "category not set"})` : "No"}
Avg. Annual Turnover (last 3 yrs): ${company.avg_annual_turnover ? `₹${Number(company.avg_annual_turnover).toLocaleString("en-IN")}` : "Not provided"}
Net Worth: ${company.net_worth ? `₹${Number(company.net_worth).toLocaleString("en-IN")}` : "Not provided"}
Largest Single Work Value: ${company.largest_work_value ? `₹${Number(company.largest_work_value).toLocaleString("en-IN")}` : "Not provided"}
Years of Experience: ${company.experience_years || "Not provided"}
Similar Works Completed: ${company.similar_works_count || "Not provided"}
Work Categories: ${(company.work_categories as string[] | undefined)?.join(", ") || "Not provided"}
States Worked In: ${(company.work_states as string[] | undefined)?.join(", ") || "Not provided"}
Contractor Class: ${company.contractor_class || "Not provided"}
Certifications: ${(company.certifications as string[] | undefined)?.join(", ") || "None"}
Licenses: ${(company.licenses as string[] | undefined)?.join(", ") || "None"}
Key Technical Personnel: ${company.key_personnel_count || "Not provided"}
Equipment Available: ${company.equipment_available ? "Yes" : "No"}
`.trim();

  const companyDocsRaw = companyDocSummaries?.length
    ? "\n\nCOMPANY SUPPORTING DOCUMENTS:\n" +
      // Sort: Company Profile & experience docs first (most useful for technical checks)
      [...companyDocSummaries]
        .sort((a, b) => {
          const priority = ["Company Profile", "CA Turnover Certificate", "Work Completion Certificate", "ISO Certificate"];
          const aP = priority.findIndex((p) => a.fileName.toLowerCase().includes(p.toLowerCase()) || a.fileName.toLowerCase().includes("profile"));
          const bP = priority.findIndex((p) => b.fileName.toLowerCase().includes(p.toLowerCase()) || b.fileName.toLowerCase().includes("profile"));
          return (aP === -1 ? 99 : aP) - (bP === -1 ? 99 : bP);
        })
        .map((s) => `--- ${s.fileName} ---\n` + s.sections.map((sec) => `[${sec.title}]\n${sec.content}`).join("\n\n"))
        .join("\n\n")
    : "";
  const companyDocsBlock = companyDocsRaw.length > 8000
    ? companyDocsRaw.slice(0, 8000) + "\n[Company docs truncated]"
    : companyDocsRaw;

  const prompt = `You are a senior government procurement specialist in India with deep expertise in tender eligibility analysis. Analyze whether the following company is eligible to bid for this tender.

TENDER${tenderTitle ? ` (${tenderTitle})` : ""} DOCUMENTS SUMMARY:
${tenderBlock}

COMPANY PROFILE:
${companyBlock}${companyDocsBlock}

INSTRUCTIONS:
Extract EVERY eligibility criterion from the tender documents. Be exhaustive — check for ALL of the following categories:

A. BIDDER ELIGIBILITY:
   - Legal Entity (company type, years of existence)
   - Registrations (GST, PAN, valid registration certificate)
   - Turnover (minimum amount, which financial years, average vs individual)
   - Net Worth (positive net worth requirements, which years)
   - Experience (minimum project value executed, type of work — IT/ICT/construction/etc., number of similar projects)
   - Tax Compliance (ITR filing, GST returns — GSTR-9/3B, which years)
   - OEM Authorization (MAF — Manufacturer Authorization Form)
   - Blacklisting declarations
   - Product conditions (new products, not refurbished)
   - Support availability (years of post-warranty support)
   - EMD (Earnest Money Deposit amount)
   - Tender Fee / Processing Fee

B. OEM / MANUFACTURER ELIGIBILITY (if applicable):
   - Manufacturing capability (units supplied in X years)
   - Certifications (ISO 9001, ISO 45001/OHSAS, ISO/IEC 20000-1, BIS, etc. — include exact standard numbers)
   - Factory license
   - Non-blacklisting declaration
   - Local support infrastructure (warehousing, spare parts in state)
   - Spare parts commitment (years)

C. TECHNICAL REQUIREMENTS:
   - Specific product specifications
   - Software requirements (MDM, ERP, etc.)
   - Delivery timeline
   - Warranty period

IMPORTANT: If a company profile field says "check company documents", look in the COMPANY SUPPORTING DOCUMENTS section for that information. If found there, mark it as present and note the source.

Respond with ONLY a valid JSON object. No markdown code blocks, no explanation.
Format:
{"verdict":"eligible|partial|not-eligible|unknown","summary":"2-3 sentence assessment covering key gaps and strengths","checks":[{"criterion":"Name","required":"Exact requirement from tender","yours":"Company value or status","pass":true,"note":"Brief explanation with evidence"}]}

Rules:
- Extract 10-20+ criteria if present — be thorough, not minimal.
- For the "pass" field: output boolean true/false, or the string "unknown" (with quotes) if threshold is ambiguous.
- Use exact amounts and thresholds from the tender (e.g. "Min Rs.25 Crore avg turnover for FY 2022-25").
- Include EMD, tender fee, performance security as separate criteria.
- Only set pass to false if there is a clear mismatch or a required document/credential is missing.
- verdict: "eligible" if all pass, "partial" if some pass/unknown, "not-eligible" if critical failures, "unknown" if no criteria found.`;

  const tElig = typeof performance !== "undefined" ? performance.now() : 0;
  console.info(`[TenderPerf] eligibility:promptSize=${prompt.length} chars (summariesBlock≈${summariesBlock.length}, raw≈${rawBlock.length})`);

  const eligMaxTok = (() => {
    const n = Number(import.meta.env.VITE_OLLAMA_ELIGIBILITY_MAX_TOKENS);
    if (Number.isFinite(n) && n > 0) return Math.floor(n);
    return eligCfg.provider === "ollama" ? 4096 : 8192;
  })();

  const response = await llmChat({
    messages: [{ role: "user", content: prompt }],
    temperature: 0,
    max_tokens: eligMaxTok,
    task: "eligibility",
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`LLM API error: ${err}`);
  }

  if (typeof performance !== "undefined") {
    tenderPerf("eligibility:llm", performance.now() - tElig, `prompt≈${prompt.length}chars`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";
  
  // Guard against empty AI responses (common in timeouts or huge context overloads)
  if (!raw.trim()) {
    console.warn("[Eligibility] AI returned an empty response. Returning unknown verdict.");
    return {
      verdict: "unknown",
      summary: "The AI returned an empty response, likely due to document size or processing timeout. Please re-run the check manually from the details page.",
      checks: []
    };
  }

  let parsed: EligibilityResult | null = null;

  // Try parsing the raw output directly
  try {
    parsed = JSON.parse(raw.trim()) as EligibilityResult;
    if (parsed?.verdict && Array.isArray(parsed.checks)) return parsed;
  } catch { /* fall through to cleaning */ }

  const cleaned = cleanJsonResponse(raw);
  if (!cleaned.trim()) {
    return {
      verdict: "unknown",
      summary: "The AI response contained no valid JSON structure. Manual review is recommended.",
      checks: []
    };
  }

  try {
    parsed = JSON.parse(cleaned) as EligibilityResult;
    if (parsed?.verdict && Array.isArray(parsed.checks)) return parsed;
  } catch {
    // Brace-balanced object (avoids cleanJson last-`}` bug when strings contain `}`)
    const balanced = extractFirstBalancedJsonObject(stripThinkBlocks(raw));
    if (balanced) {
      try {
        const repaired = repairJsonStrings(balanced);
        parsed = JSON.parse(repaired) as EligibilityResult;
        if (parsed?.verdict && Array.isArray(parsed.checks)) return parsed;
      } catch {
        /* fall through */
      }
    }
  }

  console.warn("[Eligibility] Primary JSON parse failed; attempting regex recovery. Snippet:", raw.slice(0, 120));

  {
    const verdictMatch = cleaned.match(/"verdict"\s*:\s*"(eligible|partial|not-eligible|unknown)"/);
    const summaryMatch = cleaned.match(/"summary"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    let checks: EligibilityCheck[] = [];

    const simpleMatches = [...cleaned.matchAll(/\{\s*"criterion"\s*:\s*"([^"]*)"\s*,\s*"required"\s*:\s*"([^"]*)"\s*,\s*"yours"\s*:\s*"([^"]*)"\s*,\s*"pass"\s*:\s*(true|false|"unknown")(?:\s*,\s*"note"\s*:\s*"([^"]*)")?\s*\}/g)];
    if (simpleMatches.length > 0) {
      checks = simpleMatches.map((m) => ({
        criterion: m[1],
        required: m[2],
        yours: m[3],
        pass: m[4] === "true" ? true : m[4] === "false" ? false : "unknown",
        note: m[5] || undefined,
      }));
    } else {
      const checksStart = cleaned.indexOf('"checks"');
      if (checksStart >= 0) {
        const arrayStart = cleaned.indexOf("[", checksStart);
        if (arrayStart >= 0) {
          let depth = 0;
          let objStart = -1;
          for (let i = arrayStart; i < cleaned.length; i++) {
            const c = cleaned[i];
            if (c === "{") {
              if (depth === 0) objStart = i;
              depth++;
            } else if (c === "}") {
              depth--;
              if (depth === 0 && objStart >= 0) {
                const objStr = cleaned.slice(objStart, i + 1);
                try {
                  const checkParsed = JSON.parse(objStr) as EligibilityCheck;
                  if (checkParsed.criterion && (typeof checkParsed.pass === "boolean" || checkParsed.pass === "unknown")) checks.push(checkParsed);
                } catch { /* skip malformed */ }
                objStart = -1;
              }
            } else if (c === "]") break;
          }
        }
      }
    }

    if (verdictMatch) {
      return {
        verdict: verdictMatch[1] as EligibilityResult["verdict"],
        summary: (summaryMatch?.[1] ?? "Assessment partially recovered from malformed output.").replace(/\\n/g, "\n"),
        checks,
      };
    }
    
    // Final fallback: return a valid but unknown result instead of crashing
    return {
      verdict: "unknown",
      summary: "AI response failed validation. Please manually verify requirements.",
      checks: []
    };
  }
}



/**
 * Calls local OCR service (proxied at /ocr-api) to extract structured content.
 */
export async function extractTextWithDocling(
  file: File,
  onProgress?: (progress: number) => void
): Promise<{
  text: string;
  structured: any;
  tables: Array<{ caption: string; data: string[][] }>;
  pages: number;
}> {
  const formData = new FormData();
  formData.append('file', file);

  onProgress?.(10);
  console.log(`[LocalOCR] Starting OCR for "${file.name}"...`);

  // ── Step 0: Connectivity Probe (DECISIVE) ──
  try {
    const probeController = new AbortController();
    const probeTimeout = setTimeout(() => probeController.abort(), 3000);
    
    const probe = await fetch('/ocr-api/health', { 
      method: 'GET', 
      signal: probeController.signal 
    });
    
    clearTimeout(probeTimeout);
    if (!probe.ok) throw new Error("Health check returned status " + probe.status);
    console.log("[LocalOCR] Health check SUCCESS. Proceeding with OCR.");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[LocalOCR] Health check FAILED: ${msg}. Aborting OCR to prevent hang.`);
    throw new Error("Local OCR service is not reachable via /ocr-api (target is usually http://127.0.0.1:8100). Start OCR and retry.");
  }

  const controller = new AbortController();
  const timeoutMs = 90000; // 90 second timeout for OCR
  const timeoutId = setTimeout(() => {
    controller.abort();
    console.error(`[LocalOCR] OCR request timed out after ${timeoutMs}ms`);
  }, timeoutMs);

  try {
    console.log(`[LocalOCR] POSTing to /ocr-api/v1/ocr (Timeout: ${timeoutMs / 1000}s)...`);
    const response = await fetch('/ocr-api/v1/ocr', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    onProgress?.(50);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("❌ Local OCR API error:", response.status, errorText);
      throw new Error(`Local OCR failed (${response.status}): ${errorText}`);
    }

    onProgress?.(80);

    const result = await response.json();
    console.log("✅ Local OCR response received:", {
      textLength: result.text?.length || 0,
      tablesCount: result.tables?.length || 0,
      pages: result.pages
    });
    
    onProgress?.(100);

    return {
      text: result.text || '',
      structured: result.structured || {},
      tables: (result.tables || []).map((t: any) => ({
        caption: t.caption || '',
        data: Array.isArray(t.data) 
          ? t.data.map((row: any) => 
              Array.isArray(row) 
                ? row.map((cell: any) => {
                    // OCR server may return cell objects: { "text": "...", "row_span": 1, ... }
                    if (typeof cell === 'object' && cell !== null) {
                      return cell.text || '';
                    }
                    return String(cell || '');
                  }) 
                : []
            ) 
          : []
      })),
      pages: result.pages || 1,
    };
  } catch (err) {
    console.error("❌ Local OCR fetch error:", err);
    throw err;
  }
}


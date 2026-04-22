import { useCallback, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { extractDocumentTextFromBuffer, summarizeDocument } from "../lib/groqSummarize";
import { fetchTenderBundle, type DocStructureState } from "./tenderDetailsFetch";
import type { SummaryState } from "./tenderDetailsTypes";

type HydratedBundle = NonNullable<Awaited<ReturnType<typeof fetchTenderBundle>>>;

/**
 * Per-document AI summary / OCR UI state for the tender details page.
 * Resets expanded preview + summary panels when the loaded tender id changes.
 */
export function useTenderDocuments() {
  const [summaries, setSummaries] = useState<Record<string, SummaryState>>({});
  const [docStructures, setDocStructures] = useState<Record<string, DocStructureState | null>>({});
  const [ocrProgress, setOcrProgress] = useState(0);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);

  const summariesRef = useRef(summaries);
  summariesRef.current = summaries;

  const lastHydratedTenderId = useRef<string | null>(null);

  const hydrateFromServerBundle = useCallback((tenderId: string, bundle: HydratedBundle) => {
    if (lastHydratedTenderId.current !== tenderId) {
      lastHydratedTenderId.current = tenderId;
      setSummaries({});
      setDocStructures({});
      setExpandedDocId(null);
      setPreviewDocId(null);
      setOcrProgress(0);
    }
    if (Object.keys(bundle.summaries).length) setSummaries(bundle.summaries);
    if (Object.keys(bundle.docStructures).length) setDocStructures(bundle.docStructures);
  }, []);

  const togglePreview = useCallback((docId: string) => {
    setPreviewDocId((prev) => (prev === docId ? null : docId));
  }, []);

  const toggleSummary = useCallback((docId: string) => {
    setExpandedDocId((prev) => (prev === docId ? null : docId));
  }, []);

  const runSummarize = useCallback(async (doc: { id: string; file_name: string; public_url: string }, _force = false) => {
    if (summariesRef.current[doc.id]?.status === "loading") return;

    setSummaries((prev) => ({ ...prev, [doc.id]: { status: "loading" } }));
    setOcrProgress(0);
    setDocStructures((prev) => ({ ...prev, [doc.id]: null }));

    try {
      const match = doc.public_url.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
      if (!match) throw new Error("Could not parse storage URL");

      const [, bucket, path] = match;
      const { data: blob, error: downloadError } = await supabase.storage
        .from(bucket)
        .download(decodeURIComponent(path));

      if (downloadError || !blob) throw new Error(`Download failed: ${downloadError?.message}`);

      console.log(`[TenderDetails] Downloaded "${doc.file_name}": ${blob.size} bytes, Type: ${blob.type}`);
      const ab = await blob.arrayBuffer();
      console.log(`[TenderDetails] ArrayBuffer byteLength: ${ab.byteLength}`);

      const extraction = await extractDocumentTextFromBuffer(ab, doc.file_name, (progress) => {
        setOcrProgress(progress);
      });

      const extractedText = extraction.text;

      if (extraction.tables || extraction.pages) {
        setDocStructures((prev) => ({
          ...prev,
          [doc.id]: {
            tables: extraction.tables || [],
            pages: extraction.pages || 1,
          },
        }));
      }

      if (!extractedText.trim()) {
        throw new Error(
          "No extractable text found in this document. " +
            "It may be a scanned image without OCR, password-protected, or empty.",
        );
      }

      const summaryResult = await summarizeDocument(extractedText, doc.file_name);

      const { error: updateError } = await supabase
        .from("tender_documents")
        .update({
          ai_summary: {
            sections: summaryResult.sections,
            tables: extraction.tables || [],
            pages: extraction.pages || 1,
          },
          ai_summary_at: new Date().toISOString(),
        })
        .eq("id", doc.id);

      if (updateError) {
        console.warn("⚠ Failed to persist summary to Supabase:", updateError);
      }

      setSummaries((prev) => ({
        ...prev,
        [doc.id]: {
          status: "done",
          sections: summaryResult.sections,
          cached: false,
        },
      }));
      setExpandedDocId(doc.id);
    } catch (err: unknown) {
      console.error("❌ Summarization failed for", doc.file_name, err);

      let errorMsg = "Failed to summarize document.";
      if (err instanceof Error) {
        if (err.message === "GROQ_KEY_MISSING") {
          errorMsg =
            "LLM not configured. Set VITE_GROQ_API_KEY in .env for Groq, or VITE_USE_OLLAMA=true for local Ollama, then restart the dev server.";
        } else if (err.message?.includes("UNSUPPORTED_TYPE")) {
          errorMsg = "Unsupported file format. Please convert to PDF, DOCX, or XLSX.";
        } else if (err.message?.includes("No extractable text")) {
          errorMsg = err.message;
        } else {
          errorMsg = err.message;
        }
      }

      setSummaries((prev) => ({
        ...prev,
        [doc.id]: { status: "error", message: errorMsg },
      }));
    }
  }, []);

  return {
    summaries,
    setSummaries,
    docStructures,
    ocrProgress,
    expandedDocId,
    previewDocId,
    togglePreview,
    toggleSummary,
    runSummarize,
    hydrateFromServerBundle,
  };
}

import type { Dispatch, SetStateAction } from "react";
import { supabase } from "../supabaseClient";
import { extractDocumentTextFromBuffer, summarizeDocument, checkTenderEligibility } from "../lib/groqSummarize";
import { logActivity } from "../lib/activityLog";
import { fetchCompanyProfileBundle } from "./tenderDetailsFetch";
import type { SummaryState, Tender } from "./tenderDetailsTypes";

export type FullReanalysisResult = { ok: true } | { ok: false; reason: "no_text" };

/**
 * Re-extracts text from all active tender documents, rebuilds package summary + eligibility, persists to DB.
 * Updates per-document summaries in Supabase and merges UI state via `setSummaries`.
 */
export async function runFullTenderReanalysis(args: {
  tenderId: string;
  tender: Tender;
  summaries: Record<string, SummaryState>;
  setSummaries: Dispatch<SetStateAction<Record<string, SummaryState>>>;
}): Promise<FullReanalysisResult> {
  const { tenderId, tender, summaries, setSummaries } = args;
  let combinedText = "";
  const allDocs = (tender.tender_documents || []).filter((doc) => !doc.deleted_at);

  for (const doc of allDocs) {
    const existing = summaries[doc.id];
    if (existing?.status === "done" && existing.sections?.length) {
      combinedText +=
        `\n--- SOURCE: ${doc.file_name} ---\n` +
        `${existing.sections.map((s) => `${s.title}:\n${s.content}`).join("\n")}\n`;
      continue;
    }
    try {
      const match = doc.public_url.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
      if (!match) continue;
      const [, bucket, storagePath] = match;
      const { data, error } = await supabase.storage.from(bucket).download(decodeURIComponent(storagePath));
      if (error || !data) continue;
      const ab = await data.arrayBuffer();
      const extraction = await extractDocumentTextFromBuffer(ab, doc.file_name);
      const docSummary = await summarizeDocument(extraction.text.slice(0, 40000), doc.file_name);
      setSummaries((prev) => ({
        ...prev,
        [doc.id]: { status: "done", sections: docSummary.sections, cached: false },
      }));
      await supabase
        .from("tender_documents")
        .update({
          ai_summary: { sections: docSummary.sections },
          ai_summary_at: new Date().toISOString(),
        })
        .eq("id", doc.id);
      combinedText += `\n--- SOURCE: ${doc.file_name} ---\n${extraction.text}\n`;
    } catch (err) {
      console.warn(`Reanalysis: failed to process ${doc.file_name}:`, err);
    }
  }

  if (!combinedText.trim()) {
    alert("No text could be extracted from any documents.");
    return { ok: false, reason: "no_text" };
  }

  const { company: companyData, companyDocs: bundleDocs } = await fetchCompanyProfileBundle();
  const compDocSummaries = bundleDocs.map((d) => ({
    fileName: `${d.docType}: ${d.fileName}`,
    sections: d.sections,
  }));

  const overallSummary = await summarizeDocument(combinedText.slice(0, 90000), tender.title || "Tender Package");
  const eligibility = await checkTenderEligibility(
    combinedText.slice(0, 90000),
    [{ fileName: tender.title || "All Documents", sections: overallSummary.sections }],
    companyData || {},
    tender.title || "Tender",
    compDocSummaries,
  );

  await supabase
    .from("tenders")
    .update({
      ai_summary: JSON.stringify(overallSummary),
      ai_eligibility: eligibility,
    })
    .eq("id", tenderId);

  await logActivity("tender_reanalyzed", "tender", tenderId, {
    title: tender.title,
    verdict: eligibility.verdict,
  });

  return { ok: true };
}

import { supabase } from "../supabaseClient";
import type { EligibilityResult, SummarySection } from "../lib/groqSummarize";
import type { CompanyProfile, Document, SummaryState, Tender } from "./tenderDetailsTypes";

export type DocStructureState = {
  tables: Array<{ caption: string; data: string[][] }>;
  pages: number;
};

export type EligibilityUiState = {
  status: "done";
  result: EligibilityResult;
  cached: true;
};

/**
 * Loads a tender row with nested documents and derives cached summary / OCR structure maps.
 */
export async function fetchTenderBundle(tenderId: string): Promise<{
  tender: Tender;
  summaries: Record<string, SummaryState>;
  docStructures: Record<string, DocStructureState>;
  eligibility: EligibilityUiState | null;
} | null> {
  const { data, error } = await supabase
    .from("tenders")
    .select(`*, tender_documents(*)`)
    .eq("id", tenderId)
    .single();

  if (error || !data) {
    console.error(error);
    return null;
  }

  const initial: Record<string, SummaryState> = {};
  const structures: Record<string, DocStructureState> = {};

  if (data.tender_documents?.length) {
    for (const doc of data.tender_documents as Document[]) {
      if (doc.deleted_at) continue;
      if (doc.ai_summary?.sections?.length) {
        initial[doc.id] = { status: "done", sections: doc.ai_summary.sections, cached: true };
      }
      if (doc.ai_summary?.tables?.length || doc.ai_summary?.pages) {
        structures[doc.id] = {
          tables: doc.ai_summary.tables || [],
          pages: doc.ai_summary.pages || 1,
        };
      }
    }
  }

  const eligibility: EligibilityUiState | null = data.ai_eligibility
    ? { status: "done", result: data.ai_eligibility as EligibilityResult, cached: true }
    : null;

  return {
    tender: data as Tender,
    summaries: initial,
    docStructures: structures,
    eligibility,
  };
}

export type CompanyDocSummaryRow = {
  fileName: string;
  docType: string;
  sections: SummarySection[];
};

/**
 * Loads company profile plus summarized company documents for eligibility context.
 */
export async function fetchCompanyProfileBundle(): Promise<{
  company: CompanyProfile | null;
  companyDocs: CompanyDocSummaryRow[];
}> {
  const { data } = await supabase.from("company_profile").select("*").limit(1).single();

  const { data: docs } = await supabase
    .from("company_documents")
    .select("file_name, doc_type, ai_summary")
    .not("ai_summary", "is", null);

  const companyDocs: CompanyDocSummaryRow[] = (docs || [])
    .filter((d) => d.ai_summary?.sections?.length)
    .map((d) => ({
      fileName: d.file_name,
      docType: d.doc_type,
      sections: d.ai_summary!.sections as SummarySection[],
    }));

  return { company: (data as CompanyProfile) ?? null, companyDocs };
}

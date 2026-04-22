import type { EligibilityResult, SummarySection } from "../lib/groqSummarize";

/** Eligibility UI + async states on the tender details page. */
export type TenderDetailsEligibilityState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; result: EligibilityResult; cached?: boolean }
  | { status: "error"; message: string };

export interface Document {
  id: string;
  file_name: string;
  public_url: string;
  file_type?: string;
  file_size?: number;
  storage_path?: string;
  document_type?: "original" | "corrigendum";
  deleted_at?: string | null;
  ai_summary?: {
    sections: SummarySection[];
    tables?: Array<{ caption: string; data: string[][] }>;
    pages?: number;
  } | null;
  ai_summary_at?: string | null;
}

export interface Tender {
  id: string;
  title: string;
  reference_no: string;
  description: string;
  authority_name: string;
  authority_type: string;
  state: string;
  district: string;
  estimated_value: number | string | null;
  emd_amount: number | string | null;
  tender_fee: number | string | null;
  bid_end_date: string;
  published_date: string;
  status: string;
  eligibility_criteria: string;
  required_turnover: number | string | null;
  required_experience_years: number | string | null;
  ai_eligibility: EligibilityResult | null;
  /** Tender-level summary JSON (same shape as import analysis). */
  ai_summary?: { sections: SummarySection[]; raw?: string } | string | null;
  tender_documents: Document[];
  deleted_at?: string | null;
}

export interface CompanyProfile {
  id?: string;
  company_name?: string;
  avg_annual_turnover?: number | null;
  net_worth?: number | null;
  largest_work_value?: number | null;
  experience_years?: number | null;
  similar_works_count?: number | null;
  work_categories?: string[];
  certifications?: string[];
  licenses?: string[];
  msme_registered?: boolean;
  contractor_class?: string;
  equipment_available?: boolean;
}

export type SummaryState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; sections: SummarySection[]; cached?: boolean }
  | { status: "error"; message: string };

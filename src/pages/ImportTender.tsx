import React, { useRef, useState, useEffect, useCallback } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { v4 as uuidv4 } from "uuid";
import {
  extractDocumentTextFromBuffer,
  extractTenderFields,
  summarizeDocument,
  checkTenderEligibility,
  preCheckTenderDocument,
  type ExtractionResult,
  type ExtractedTenderFields,
  type TenderSummary,
  type EligibilityResult,
  type SummarySection,
} from "../lib/groqSummarize";
import { tenderDetailsStyles } from "./tenderDetailsStyles";
import {
  findExistingLibraryDuplicate,
  findLibraryDuplicateBeforeLlm,
  type DuplicateMatchReason,
} from "@/lib/tenderDedupe";
import { getLLMDebugInfo, isOllamaEnabled } from "../lib/llmClient";
import { logActivity } from "../lib/activityLog";
import {
  Sparkles,
  Database,
  FileText,
  ShieldCheck,
  Building2,
  MapPin,
  Clock,
  IndianRupee,
  Calendar,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TenderAuditReportView } from "@/components/tender/TenderAuditReportView";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Phase = "upload" | "analyzing" | "summary-ready" | "checking-eligibility" | "results";

const EMPTY: ExtractedTenderFields = {
  title: "",
  reference_no: "",
  description: "",
  authority_name: "",
  authority_type: "",
  state: "",
  district: "",
  estimated_value: "",
  emd_amount: "",
  tender_fee: "",
  published_date: "",
  bid_end_date: "",
  eligibility_criteria: "",
  required_turnover: "",
  required_experience_years: "",
};

const fmtBytes = (b: number) =>
  b < 1_048_576 ? (b / 1024).toFixed(1) + " KB" : (b / 1_048_576).toFixed(1) + " MB";

const safe = (v: unknown): string => {
  if (v == null) return "";
  if (typeof v === "object") return (v as { message?: string }).message || JSON.stringify(v);
  return String(v);
};

const fmtMoneyDisplay = (v: string) => {
  if (!v?.trim()) return "—";
  const n = Number(v.replace(/[,₹\s]/g, ""));
  if (!isNaN(n) && String(v).trim() !== "") return `₹${n.toLocaleString("en-IN")}`;
  return v;
};

function parseRobustDate(d: string): Date | null {
  if (!d || !d.trim()) return null;
  const raw = d.trim();
  const direct = new Date(raw);
  if (!Number.isNaN(direct.getTime())) return direct;
  
  // Handle DD.MM.YYYY or DD/MM/YYYY
  const match = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})/);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]) - 1;
    let year = Number(match[3]);
    if (year < 100) year += 2000;
    const parsed = new Date(year, month, day);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return null;
}

const toInputDate = (d: string) => {
  const parsed = parseRobustDate(d);
  if (!parsed) return "";
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const dd = String(parsed.getDate()).padStart(2, "0");
  return `${y}-${m}-${dd}`;
};

const fmtDate = (d: string) => {
  const parsed = parseRobustDate(d);
  if (!parsed) return d || "—";
  return parsed.toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" });
};

const isOverdue = (d: string) => {
  const parsed = parseRobustDate(d);
  return parsed && parsed < new Date();
};

/** Load saved row + summary from Supabase when we skip Groq because the tender is already in the library. */
async function loadExistingTenderRowForImport(
  tenderId: string,
): Promise<{ fields: ExtractedTenderFields; summary: TenderSummary; eligibility: EligibilityResult | null; eligibilitySavedAt: string | null } | null> {
  const { data: row, error } = await supabase
    .from("tenders")
    .select(
      "title, reference_no, description, authority_name, authority_type, state, district, estimated_value, emd_amount, tender_fee, published_date, bid_end_date, eligibility_criteria, required_turnover, required_experience_years, ai_summary, ai_eligibility, updated_at",
    )
    .eq("id", tenderId)
    .maybeSingle();
  if (error || !row) return null;

  const r = row as Record<string, unknown>;
  const rawSummary = r.ai_summary;
  let summary: TenderSummary | null = null;
  if (typeof rawSummary === "string" && rawSummary.trim()) {
    try {
      const o = JSON.parse(rawSummary) as TenderSummary;
      if (o?.sections?.length) summary = { ...o, raw: rawSummary };
    } catch {
      /* ignore */
    }
  } else if (rawSummary && typeof rawSummary === "object" && Array.isArray((rawSummary as TenderSummary).sections)) {
    summary = rawSummary as TenderSummary;
  }
  if (!summary?.sections?.length) return null;

  const str = (k: string) => (r[k] == null ? "" : String(r[k]));
  const numStr = (k: string) => {
    const v = r[k];
    if (v == null || v === "") return "";
    if (typeof v === "number" && Number.isFinite(v)) return String(v);
    return String(v);
  };

  const fields: ExtractedTenderFields = {
    title: str("title"),
    reference_no: str("reference_no"),
    description: str("description"),
    authority_name: str("authority_name"),
    authority_type: str("authority_type"),
    state: str("state"),
    district: str("district"),
    estimated_value: numStr("estimated_value"),
    emd_amount: numStr("emd_amount"),
    tender_fee: numStr("tender_fee"),
    published_date: str("published_date"),
    bid_end_date: str("bid_end_date"),
    eligibility_criteria: str("eligibility_criteria"),
    required_turnover: numStr("required_turnover"),
    required_experience_years: numStr("required_experience_years"),
  };

  const parseEligibility = (v: unknown): EligibilityResult | null => {
    if (!v) return null;
    if (typeof v === "string") {
      try {
        return parseEligibility(JSON.parse(v));
      } catch {
        return null;
      }
    }
    if (typeof v !== "object") return null;
    const o = v as Partial<EligibilityResult> & { checks?: unknown };
    if (!Array.isArray(o.checks) || typeof o.verdict !== "string") return null;
    return o as EligibilityResult;
  };

  return {
    fields,
    summary,
    eligibility: parseEligibility(r.ai_eligibility),
    eligibilitySavedAt: r.updated_at == null ? null : String(r.updated_at),
  };
}

const fileFingerprint = (f: File) => `${f.name}\0${f.size}\0${f.lastModified}`;

/** Same idea as TenderDetails: merge edited master fields into eligibility context. */
function buildTenderSummariesForEligibility(
  pkgLabel: string,
  summary: TenderSummary,
  fields: ExtractedTenderFields,
): { fileName: string; sections: SummarySection[] }[] {
  const out: { fileName: string; sections: SummarySection[] }[] = [
    { fileName: pkgLabel, sections: summary.sections },
  ];
  const lines: string[] = [];
  if (fields.eligibility_criteria?.trim()) lines.push(`Eligibility Text: ${fields.eligibility_criteria.trim()}`);
  if (fields.required_turnover?.trim()) lines.push(`Required Turnover (INR): ${fields.required_turnover}`);
  if (fields.required_experience_years?.trim()) lines.push(`Required Experience (years): ${fields.required_experience_years}`);
  if (lines.length) {
    out.push({
      fileName: "Tender Master Record",
      sections: [{ title: "Eligibility & Requirements", content: lines.join("\n") }],
    });
  }
  return out;
}

const LOADER_MESSAGES = [
  "Reading your tender package…",
  "Extracting key dates, EMD, and deadlines…",
  "Building a structured summary of the documents…",
  "Cross-checking each requirement against your company profile…",
  "Scoring eligibility — almost there…",
];

const UPLOAD_CSS = `
  .imp-wrap {
    font-family: 'IBM Plex Sans', -apple-system, sans-serif;
    min-height: calc(100vh - 72px);
    background: linear-gradient(160deg, #f1f5f9 0%, #e8eef6 40%, #f0eef8 100%);
    color: #1e293b;
    display: flex; align-items: center; justify-content: center;
    padding: 32px 24px;
    position: relative; overflow: hidden;
  }
  .imp-wrap::before {
    content: ""; position: absolute; inset: 0; pointer-events: none;
    background:
      radial-gradient(ellipse 60% 50% at 10% 0%, rgba(2,132,199,0.06), transparent 50%),
      radial-gradient(ellipse 50% 40% at 90% 90%, rgba(124,58,237,0.05), transparent 45%);
  }
  .imp-hero-container {
    position: relative; z-index: 1; width: 100%; max-width: 720px;
    display: flex; flex-direction: column; gap: 0;
  }
  .imp-hero-header {
    text-align: center; margin-bottom: 32px;
  }
  .imp-hero-icon {
    width: 56px; height: 56px; margin: 0 auto 20px; border-radius: 16px;
    background: linear-gradient(135deg, #0284c7, #7c3aed);
    display: flex; align-items: center; justify-content: center;
    box-shadow: 0 8px 32px rgba(2,132,199,0.2), 0 2px 8px rgba(124,58,237,0.15);
  }
  .imp-hero-title {
    font-size: 28px; font-weight: 800; color: #0f172a; letter-spacing: -0.02em; line-height: 1.2;
  }
  .imp-hero-subtitle {
    font-size: 15px; color: #64748b; margin-top: 10px; line-height: 1.6; max-width: 480px; margin-left: auto; margin-right: auto;
  }
  .imp-upload-card {
    background: #fff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px;
    box-shadow: 0 4px 24px rgba(15,23,42,0.06), 0 1px 3px rgba(15,23,42,0.04);
  }
  .imp-dropzone {
    border: 2px dashed #cbd5e1; border-radius: 14px; padding: 56px 32px; text-align: center; cursor: pointer;
    background: linear-gradient(180deg, #f8fafc, #fff); transition: all 0.2s ease;
    position: relative;
  }
  .imp-dropzone:hover, .imp-dropzone.drag {
    border-color: #0284c7; background: linear-gradient(180deg, #f0f9ff, #fff);
    box-shadow: 0 0 0 4px rgba(2,132,199,0.08);
  }
  .imp-dropzone.drag { transform: scale(1.005); }
  .imp-drop-icon {
    width: 44px; height: 44px; margin: 0 auto 16px; border-radius: 12px;
    background: rgba(2,132,199,0.08); display: flex; align-items: center; justify-content: center;
  }
  .imp-drop-title { font-size: 16px; font-weight: 700; color: #0f172a; margin-bottom: 6px; }
  .imp-drop-sub { font-size: 13px; color: #94a3b8; }
  .imp-drop-formats {
    display: flex; gap: 6px; justify-content: center; margin-top: 14px; flex-wrap: wrap;
  }
  .imp-drop-format {
    font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
    padding: 3px 10px; border-radius: 6px; border: 1px solid #e2e8f0; color: #64748b; background: #f8fafc;
  }
  .imp-filechip {
    display: flex; align-items: center; gap: 10px; background: #fff; border: 1px solid #e2e8f0;
    border-radius: 10px; padding: 12px 14px; margin-top: 10px;
    transition: border-color 0.15s;
  }
  .imp-filechip:hover { border-color: #94a3b8; }
  .imp-filechip-icon {
    width: 34px; height: 34px; border-radius: 8px; background: rgba(2,132,199,0.08);
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .imp-filechip-name { font-size: 13px; font-weight: 600; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: #0f172a; }
  .imp-filechip-size { font-size: 11px; color: #94a3b8; flex-shrink: 0; }
  .imp-del {
    width: 28px; height: 28px; border: none; background: #fef2f2; color: #dc2626; border-radius: 8px;
    cursor: pointer; font-size: 18px; line-height: 1; transition: background 0.15s;
  }
  .imp-del:hover { background: #fee2e2; }
  .imp-btn-primary {
    display: inline-flex; align-items: center; gap: 8px; padding: 12px 28px; border-radius: 12px; border: none;
    background: linear-gradient(135deg, #0f172a, #1e293b); color: #fff; font-size: 14px; font-weight: 700;
    cursor: pointer; font-family: inherit; transition: all 0.2s; box-shadow: 0 2px 8px rgba(15,23,42,0.15);
  }
  .imp-btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 16px rgba(15,23,42,0.2); }
  .imp-btn-primary:disabled { opacity: 0.45; cursor: not-allowed; transform: none; box-shadow: none; }
  .imp-btn-primary.imp-btn-accent {
    background: linear-gradient(135deg, #0284c7, #0369a1);
    box-shadow: 0 2px 12px rgba(2,132,199,0.25);
  }
  .imp-btn-primary.imp-btn-accent:hover { box-shadow: 0 4px 20px rgba(2,132,199,0.35); }
  .imp-analyze-row { display: flex; justify-content: center; margin-top: 24px; gap: 10px; align-items: center; }
  .imp-support-section {
    margin-top: 24px; padding-top: 20px; border-top: 1px solid #f1f5f9;
  }
  .imp-support-label {
    font-size: 12px; font-weight: 600; color: #475569; margin-bottom: 10px;
    display: flex; align-items: center; gap: 6px;
  }
  .imp-btn-outline {
    display: inline-flex; align-items: center; gap: 6px; padding: 9px 18px; border-radius: 10px;
    border: 1px solid #e2e8f0; background: #fff; color: #475569; font-size: 13px; font-weight: 600;
    cursor: pointer; font-family: inherit; transition: all 0.15s;
  }
  .imp-btn-outline:hover { border-color: #94a3b8; background: #f8fafc; }
  .imp-progress-wrap { margin-top: 24px; }
  .imp-progress-bar { height: 4px; background: #e2e8f0; border-radius: 4px; overflow: hidden; }
  .imp-progress-fill { height: 100%; background: #0369a1; transition: width 0.25s ease; }
  .imp-progress-label { font-size: 12px; color: #64748b; margin-bottom: 8px; }
  .imp-spinner {
    width: 14px; height: 14px; border: 2px solid #e2e8f0; border-top-color: #0369a1; border-radius: 50%;
    animation: imp-spin 0.65s linear infinite;
  }
  @keyframes imp-spin { to { transform: rotate(360deg); } }
  .imp-error {
    margin-top: 14px; padding: 12px 14px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; color: #dc2626; font-size: 13px;
  }
  .imp-field { margin-bottom: 12px; }
  .imp-field label { display: block; font-size: 11px; font-weight: 600; color: #64748b; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.06em; }
  .imp-input, .imp-textarea {
    width: 100%; padding: 8px 10px; border: 1px solid #e2e8f0; border-radius: 8px; font-size: 13px; font-family: inherit; background: #fff;
  }
  .imp-textarea { min-height: 72px; resize: vertical; }
  .imp-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  @media (max-width: 640px) { .imp-grid-2 { grid-template-columns: 1fr; } }

  .imp-loader-overlay {
    position: fixed; inset: 0; z-index: 10000;
    background: linear-gradient(145deg, hsl(225 25% 97%), hsl(225 30% 94%), hsl(235 22% 95%));
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 32px 24px; text-align: center;
    animation: imp-fade-in 0.35s ease;
    overflow: hidden;
  }
  .imp-loader-overlay::before {
    content: "";
    position: absolute; inset: 0; pointer-events: none; z-index: 0;
    opacity: 0.85;
    background:
      radial-gradient(ellipse 85% 55% at 15% 5%, hsl(42 100% 55% / 0.09), transparent 52%),
      radial-gradient(ellipse 70% 50% at 92% 88%, hsl(255 50% 60% / 0.07), transparent 48%);
  }
  @keyframes imp-fade-in { from { opacity: 0; } to { opacity: 1; } }
  .imp-loader-inner { max-width: 420px; width: 100%; position: relative; z-index: 1; }
  .imp-loader-pulse {
    width: 72px; height: 72px; margin: 0 auto 28px; border-radius: 50%;
    background: radial-gradient(circle at 32% 28%, hsl(199 89% 48% / 0.22), hsl(225 30% 93%));
    border: 2px solid hsl(199 70% 42% / 0.35);
    box-shadow: 0 8px 32px hsl(215 25% 27% / 0.08);
    animation: imp-pulse 2s ease-in-out infinite;
  }
  @keyframes imp-pulse {
    0%, 100% { transform: scale(1); opacity: 1; }
    50% { transform: scale(1.05); opacity: 0.95; }
  }
  .imp-loader-title {
    font-size: 13px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase;
    color: hsl(215 20% 38%); margin-bottom: 12px;
  }
  .imp-loader-msg {
    font-size: 18px; font-weight: 600; color: hsl(222 47% 11%); line-height: 1.45; min-height: 3.2em;
    transition: opacity 0.35s ease;
  }
  .imp-loader-sub {
    font-size: 13px; color: hsl(215 16% 42%); margin-top: 16px; line-height: 1.55;
  }
  .imp-loader-dots { display: flex; gap: 8px; justify-content: center; margin-top: 28px; }
  .imp-loader-dot {
    width: 8px; height: 8px; border-radius: 50%; background: hsl(199 89% 42%);
    animation: imp-dot 1.2s ease-in-out infinite;
  }
  .imp-loader-dot:nth-child(2) { animation-delay: 0.2s; opacity: 0.75; }
  .imp-loader-dot:nth-child(3) { animation-delay: 0.4s; opacity: 0.5; }
  @keyframes imp-dot {
    0%, 100% { transform: translateY(0); }
    50% { transform: translateY(-6px); }
  }
  .imp-loader-bar-wrap { margin-top: 28px; height: 4px; background: hsl(215 20% 88%); border-radius: 4px; overflow: hidden; }
  .imp-loader-bar-fill { height: 100%; background: linear-gradient(90deg, hsl(199 89% 40%), hsl(199 89% 48%)); border-radius: 4px; transition: width 0.35s ease; }
`;

const ImportTender: React.FC = () => {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const supRef = useRef<HTMLInputElement>(null);
  const extractionCacheRef = useRef<Map<string, ExtractionResult>>(new Map());
  const analysisLockRef = useRef(false);
  /** When user confirms “Analyze anyway” after a non-tender warning, skip the pre-check once. */
  const skipTenderPrecheckRef = useRef(false);

  const [phase, setPhase] = useState<Phase>("upload");
  const [loaderMsgIdx, setLoaderMsgIdx] = useState(0);
  const [drag, setDrag] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [analysisLabel, setAnalysisLabel] = useState("");

  const [mainFiles, setMainFiles] = useState<File[]>([]);
  const [supportFiles, setSupportFiles] = useState<File[]>([]);

  const [fields, setFields] = useState<ExtractedTenderFields>(EMPTY);
  const [summaryData, setSummaryData] = useState<TenderSummary | null>(null);
  const [eligibilityData, setEligibilityData] = useState<EligibilityResult | null>(null);
  const [eligibilityLoadedFromDbAt, setEligibilityLoadedFromDbAt] = useState<string | null>(null);
  const [docSummaries, setDocSummaries] = useState<Record<string, { sections: SummarySection[] }>>({});
  const [docStructures, setDocStructures] = useState<Record<string, { tables: unknown[]; pages: number }>>({});

  // Cached text for eligibility re-check without re-extracting documents
  const analysisTextRef = useRef<{ truncatedCombined: string; pkgLabel: string } | null>(null);
  // Auto-saved tender id (set after eligibility check auto-saves to Supabase)
  const savedTenderIdRef = useRef<string | null>(null);

  const [company, setCompany] = useState<Record<string, unknown> | null>(null);
  const [companyDocs, setCompanyDocs] = useState<{ fileName: string; docType: string; sections: SummarySection[] }[]>([]);

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [importTab, setImportTab] = useState<"summary" | "eligibility">("summary");
  /** True after summary analysis persisted a row (triggers badge re-render). */
  const [librarySaved, setLibrarySaved] = useState(false);
  /** Set when this package matches an existing library tender (no second insert). */
  const [duplicateInfo, setDuplicateInfo] = useState<{
    id: string;
    title: string;
    reason: DuplicateMatchReason;
  } | null>(null);

  const [nonTenderDialogOpen, setNonTenderDialogOpen] = useState(false);
  const [nonTenderDialogMessage, setNonTenderDialogMessage] = useState("");

  /** Avoid empty shell if phase desyncs from summary (e.g. HMR) — show upload again. */
  useEffect(() => {
    if ((phase === "summary-ready" || phase === "results") && summaryData == null) {
      setPhase("upload");
    }
  }, [phase, summaryData]);

  useEffect(() => {
    void (async () => {
      const { data: comp } = await supabase.from("company_profile").select("*").limit(1).single();
      if (comp) setCompany(comp as Record<string, unknown>);
      const { data: docs } = await supabase
        .from("company_documents")
        .select("file_name, doc_type, ai_summary")
        .not("ai_summary", "is", null);
      if (docs) {
        setCompanyDocs(
          docs
            .filter((d) => d.ai_summary?.sections?.length)
            .map((d) => ({
              fileName: d.file_name,
              docType: d.doc_type,
              sections: d.ai_summary!.sections,
            })),
        );
      }
    })();
  }, []);

  useEffect(() => {
    if (phase !== "analyzing" && phase !== "checking-eligibility") return;
    setLoaderMsgIdx(0);
    const id = setInterval(() => {
      setLoaderMsgIdx((i) => (i + 1) % LOADER_MESSAGES.length);
    }, 3200);
    return () => clearInterval(id);
  }, [phase]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields((p) => ({ ...p, [e.target.name]: e.target.value }));

  const addFiles = (list: FileList | null, type: "main" | "support") => {
    if (!list) return;
    const arr = Array.from(list);
    if (type === "main") setMainFiles((p) => [...p, ...arr]);
    else setSupportFiles((p) => [...p, ...arr]);
  };

  /** Persist tender + documents right after extraction + summary (no eligibility yet). */
  const persistTenderAfterSummary = useCallback(
    async (
      fieldsResult: ExtractedTenderFields,
      summary: TenderSummary,
      extractionResults: Record<string, ExtractionResult>,
      allFilesList: File[],
    ) => {
      if (savedTenderIdRef.current) return;

      const dupEarly = await findExistingLibraryDuplicate(
        fieldsResult,
        allFilesList.length ? [allFilesList[0]] : [],
      );
      if (dupEarly) {
        savedTenderIdRef.current = dupEarly.id;
        setDuplicateInfo({ id: dupEarly.id, title: dupEarly.title, reason: dupEarly.reason });
        setLibrarySaved(true);
        return;
      }

      const nE = (v?: string) => (!v || !v.trim() ? null : v.trim());
      const nN = (v?: string) => (v && !isNaN(Number(v)) ? Number(v) : null);

      const { data: tender, error: tErr } = await supabase
        .from("tenders")
        .insert([
          {
            title: fieldsResult.title.trim() || allFilesList[0]?.name || "Untitled",
            reference_no: nE(fieldsResult.reference_no),
            description: nE(fieldsResult.description),
            authority_name: nE(fieldsResult.authority_name),
            authority_type: nE(fieldsResult.authority_type),
            state: nE(fieldsResult.state),
            district: nE(fieldsResult.district),
            estimated_value: nN(fieldsResult.estimated_value),
            emd_amount: nN(fieldsResult.emd_amount),
            tender_fee: nN(fieldsResult.tender_fee),
            published_date: nE(fieldsResult.published_date),
            bid_end_date: nE(fieldsResult.bid_end_date),
            eligibility_criteria: nE(fieldsResult.eligibility_criteria),
            required_turnover: nN(fieldsResult.required_turnover),
            required_experience_years: nN(fieldsResult.required_experience_years),
            ai_eligibility: null,
            ai_summary: JSON.stringify(summary),
            status: "draft",
          },
        ])
        .select()
        .single();

      if (tErr || !tender) {
        console.warn("[Import] Save after summary failed:", tErr?.message);
        return;
      }

      savedTenderIdRef.current = tender.id as string;
      setLibrarySaved(true);

      for (const file of allFilesList) {
        try {
          const ext = file.name.split(".").pop();
          const path = `tenders/${uuidv4()}.${ext}`;
          const { error: upErr } = await supabase.storage.from("tender-documents").upload(path, file);
          if (upErr) throw upErr;
          const { data: urlData } = supabase.storage.from("tender-documents").getPublicUrl(path);
          const res = extractionResults[file.name];
          const struct = { tables: res?.tables || [], pages: res?.pages || 1 };
          const docSum = { sections: summary.sections };
          await supabase.from("tender_documents").insert([
            {
              tender_id: tender.id,
              file_name: file.name,
              public_url: urlData?.publicUrl,
              storage_path: path,
              file_type: ext,
              file_size: file.size,
              ai_summary: { ...docSum, tables: struct.tables, pages: struct.pages },
              ai_summary_at: new Date().toISOString(),
            },
          ]);
        } catch (e) {
          console.warn(`[Import] Failed to attach ${file.name}:`, e);
        }
      }

      await logActivity("tender_analyzed", "tender", tender.id as string, {
        title: fieldsResult.title || allFilesList[0]?.name,
        file_names: allFilesList.map((f) => f.name),
      });
    },
    [],
  );

  // ── STEP 1: Extract text + fields + summary (fast, Groq) ────────────────
  const runSummaryAnalysis = useCallback(async () => {
    if (!mainFiles.length || analysisLockRef.current) return;
    analysisLockRef.current = true;
    setError("");
    setDuplicateInfo(null);
    setEligibilityLoadedFromDbAt(null);
    setPhase("analyzing");
    setAnalysisProgress(2);
    setAnalysisLabel("Preparing documents…");

    try {
      const allFiles = [...mainFiles, ...supportFiles];
      const results: Record<string, ExtractionResult> = {};

      for (let i = 0; i < allFiles.length; i++) {
        const file = allFiles[i];
        const fp = fileFingerprint(file);
        setAnalysisLabel(`Reading ${file.name}…`);
        let res = extractionCacheRef.current.get(fp);
        if (!res) {
          const ab = await file.arrayBuffer();
          res = await extractDocumentTextFromBuffer(ab, file.name, (p) => {
            const base = ((i + p / 100) / allFiles.length) * 40;
            setAnalysisProgress(Math.min(40, Math.round(base)));
          });
          extractionCacheRef.current.set(fp, res);
        }
        results[file.name] = res;
        setDocStructures((prev) => ({
          ...prev,
          [file.name]: { tables: res!.tables || [], pages: res!.pages || 1 },
        }));
      }

      const mainText = mainFiles.map((f) => results[f.name]?.text || "").join("\n\n---\n\n");
      const combinedText = allFiles
        .map((f) => `\n--- SOURCE: ${f.name} ---\n${results[f.name]?.text || ""}`)
        .join("\n");

      // Supabase first (file + reference from raw text) — skip Groq extract/summarize if we already have this tender.
      setAnalysisLabel("Checking library for existing tender…");
      setAnalysisProgress(34);
      const earlyDup = await findLibraryDuplicateBeforeLlm(mainFiles, mainText);
      if (earlyDup) {
        const loaded = await loadExistingTenderRowForImport(earlyDup.id);
        if (loaded) {
          const truncatedCombined = combinedText.slice(0, 90000);
          const pkgLabel = mainFiles[0]?.name || "Tender Package";
          analysisTextRef.current = { truncatedCombined, pkgLabel };
          setFields({
            ...loaded.fields,
            published_date: toInputDate(loaded.fields.published_date),
            bid_end_date: toInputDate(loaded.fields.bid_end_date),
          });
          setSummaryData(loaded.summary);
          setEligibilityData(loaded.eligibility);
          setEligibilityLoadedFromDbAt(loaded.eligibility ? loaded.eligibilitySavedAt : null);
          const ds: Record<string, { sections: SummarySection[] }> = {};
          for (const f of allFiles) ds[f.name] = { sections: loaded.summary.sections };
          setDocSummaries(ds);
          setDuplicateInfo({ id: earlyDup.id, title: earlyDup.title, reason: earlyDup.reason });
          savedTenderIdRef.current = earlyDup.id;
          setLibrarySaved(true);
          setAnalysisProgress(100);
          if (loaded.eligibility) {
            setImportTab("eligibility");
            setPhase("results");
          } else {
            setPhase("summary-ready");
          }
          analysisLockRef.current = false;
          return;
        }
      }

      if (!skipTenderPrecheckRef.current) {
        setAnalysisLabel("Checking that this looks like a tender document…");
        setAnalysisProgress(42);
        const pre = await preCheckTenderDocument(mainText);
        if (!pre.ok) {
          analysisLockRef.current = false;
          setPhase("upload");
          setAnalysisProgress(0);
          setAnalysisLabel("");
          setNonTenderDialogMessage(pre.message);
          setNonTenderDialogOpen(true);
          return;
        }
      } else {
        skipTenderPrecheckRef.current = false;
      }

      const truncatedForFields = mainText.slice(0, 15000);
      const truncatedCombined = combinedText.slice(0, 90000);
      const pkgLabel = mainFiles[0]?.name || "Tender Package";

      // Cache for the eligibility step
      analysisTextRef.current = { truncatedCombined, pkgLabel };

      setAnalysisProgress(45);
      setAnalysisLabel("Extracting tender fields & generating summary…");
      const [fieldsResult, summary] = await Promise.all([
        extractTenderFields(truncatedForFields),
        summarizeDocument(truncatedCombined, pkgLabel),
      ]);
      setFields({
        ...fieldsResult,
        published_date: toInputDate(fieldsResult.published_date),
        bid_end_date: toInputDate(fieldsResult.bid_end_date),
      });
      setSummaryData(summary);

      const ds: Record<string, { sections: SummarySection[] }> = {};
      for (const f of allFiles) ds[f.name] = { sections: summary.sections };
      setDocSummaries(ds);

      setAnalysisProgress(95);
      setAnalysisLabel("Checking library & saving…");
      const dup = await findExistingLibraryDuplicate(fieldsResult, mainFiles);
      if (dup) {
        setDuplicateInfo({ id: dup.id, title: dup.title, reason: dup.reason });
        savedTenderIdRef.current = dup.id;
        setLibrarySaved(true);
      } else {
        setDuplicateInfo(null);
        await persistTenderAfterSummary(fieldsResult, summary, results, allFiles);
      }

      setAnalysisProgress(100);
      setPhase("summary-ready");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Analysis failed.";
      setError(msg);
      setPhase("upload");
    } finally {
      analysisLockRef.current = false;
    }
  }, [mainFiles, supportFiles, persistTenderAfterSummary]);

  // ── Auto-save / update tender in Supabase (after eligibility, or rare full insert) ──
  const autoSaveTender = useCallback(async (eligibility: EligibilityResult, isRecheck: boolean) => {
    try {
      const nE = (v?: string) => (!v || !v.trim() ? null : v.trim());
      const nN = (v?: string) => (v && !isNaN(Number(v)) ? Number(v) : null);

      if (savedTenderIdRef.current) {
        await supabase.from("tenders").update({
          ai_eligibility: eligibility,
          ai_summary: summaryData ? JSON.stringify(summaryData) : null,
        }).eq("id", savedTenderIdRef.current);
        await logActivity(isRecheck ? "eligibility_rechecked" : "eligibility_checked", "tender", savedTenderIdRef.current, {
          title: fields.title,
          verdict: eligibility.verdict,
        });
        return;
      }

      const dupBeforeInsert = await findExistingLibraryDuplicate(fields, mainFiles.length ? [mainFiles[0]] : []);
      if (dupBeforeInsert) {
        savedTenderIdRef.current = dupBeforeInsert.id;
        setDuplicateInfo({ id: dupBeforeInsert.id, title: dupBeforeInsert.title, reason: dupBeforeInsert.reason });
        await supabase.from("tenders").update({
          ai_eligibility: eligibility,
          ai_summary: summaryData ? JSON.stringify(summaryData) : null,
        }).eq("id", dupBeforeInsert.id);
        await logActivity(isRecheck ? "eligibility_rechecked" : "eligibility_checked", "tender", dupBeforeInsert.id, {
          title: fields.title,
          verdict: eligibility.verdict,
        });
        return;
      }

      // Rare: eligibility ran but summary save failed — insert full row + documents
      const { data: tender, error: tErr } = await supabase
        .from("tenders")
        .insert([{
          title: fields.title.trim() || (mainFiles[0]?.name ?? "Untitled"),
          reference_no: nE(fields.reference_no),
          description: nE(fields.description),
          authority_name: nE(fields.authority_name),
          authority_type: nE(fields.authority_type),
          state: nE(fields.state),
          district: nE(fields.district),
          estimated_value: nN(fields.estimated_value),
          emd_amount: nN(fields.emd_amount),
          tender_fee: nN(fields.tender_fee),
          published_date: nE(fields.published_date),
          bid_end_date: nE(fields.bid_end_date),
          eligibility_criteria: nE(fields.eligibility_criteria),
          required_turnover: nN(fields.required_turnover),
          required_experience_years: nN(fields.required_experience_years),
          ai_eligibility: eligibility,
          ai_summary: summaryData ? JSON.stringify(summaryData) : null,
          status: "draft",
        }])
        .select()
        .single();

      if (tErr || !tender) {
        console.warn("[AutoSave] Tender insert failed:", tErr?.message);
        return;
      }

      savedTenderIdRef.current = tender.id as string;

      // Upload and link documents
      for (const file of [...mainFiles, ...supportFiles]) {
        try {
          const ext = file.name.split(".").pop();
          const path = `tenders/${uuidv4()}.${ext}`;
          const { error: upErr } = await supabase.storage.from("tender-documents").upload(path, file);
          if (upErr) throw upErr;
          const { data: urlData } = supabase.storage.from("tender-documents").getPublicUrl(path);
          const struct = docStructures[file.name];
          const docSum = docSummaries[file.name] || { sections: [] };
          await supabase.from("tender_documents").insert([{
            tender_id: tender.id,
            file_name: file.name,
            public_url: urlData?.publicUrl,
            storage_path: path,
            file_type: ext,
            file_size: file.size,
            ai_summary: { ...docSum, tables: struct?.tables || [], pages: struct?.pages || 0 },
            ai_summary_at: new Date().toISOString(),
          }]);
        } catch (e) {
          console.warn(`[AutoSave] Failed to attach ${file.name}:`, e);
        }
      }

      await logActivity("tender_analyzed", "tender", tender.id as string, {
        title: fields.title || mainFiles[0]?.name,
        verdict: eligibility.verdict,
        file_names: [...mainFiles, ...supportFiles].map((f) => f.name),
      });
    } catch (e) {
      console.warn("[AutoSave] Unexpected error:", e);
    }
  }, [fields, summaryData, mainFiles, supportFiles, docStructures, docSummaries]);

  // ── STEP 2: Eligibility check (Ollama local, triggered by user) ──────────
  const runEligibilityCheck = useCallback(async (isRecheck = false) => {
    if (!summaryData || !analysisTextRef.current || analysisLockRef.current) return;
    analysisLockRef.current = true;
    setError("");
    setImportTab("eligibility");
    setPhase("checking-eligibility");
    setAnalysisProgress(5);
    setAnalysisLabel("Checking eligibility against your company profile…");

    const { truncatedCombined, pkgLabel } = analysisTextRef.current;

    try {
      const tenderSummaries = buildTenderSummariesForEligibility(pkgLabel, summaryData, fields);

      let eligibility = await checkTenderEligibility(
        truncatedCombined,
        tenderSummaries,
        company || {},
        fields.title || pkgLabel,
        companyDocs.map((d) => ({ fileName: `${d.docType}: ${d.fileName}`, sections: d.sections })),
      );

      // Fallback local checks when AI returns nothing
      if (eligibility.checks.length === 0) {
        const checks: EligibilityResult["checks"] = [];
        if (fields.estimated_value) {
          const yours = Number(company?.avg_annual_turnover ?? 0);
          const req = Number(fields.estimated_value) * 0.5;
          if (yours > 0 && !isNaN(req))
            checks.push({
              criterion: "Annual Turnover",
              required: `~₹${req.toLocaleString("en-IN")}`,
              yours: `₹${yours.toLocaleString("en-IN")}`,
              pass: yours >= req,
              note: "Calculated from company profile.",
            });
        }
        const exp = Number(company?.experience_years ?? 0);
        if (exp > 0)
          checks.push({ criterion: "Years of Experience", required: "Check documents", yours: `${exp} years`, pass: true });
        if (checks.length)
          eligibility = { ...eligibility, verdict: "partial", summary: "AI was inconclusive. Core checks from profile.", checks };
      }

      setEligibilityData(eligibility);
      setEligibilityLoadedFromDbAt(null);
      setAnalysisProgress(80);

      // ── Auto-save to Supabase ──────────────────────────────────────────────
      await autoSaveTender(eligibility, isRecheck);

      setAnalysisProgress(100);
      setPhase("results");
      setImportTab("eligibility");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Eligibility check failed.";
      setError(msg);
      setPhase("summary-ready");
    } finally {
      analysisLockRef.current = false;
    }
  }, [summaryData, fields, company, companyDocs, autoSaveTender]);

  // ── Legacy alias kept so "Re-check Eligibility" button still works ────────
  const runFullAnalysis = useCallback(async () => {
    // If summary is already done, just re-run eligibility
    if (summaryData && analysisTextRef.current) {
      await runEligibilityCheck(true);
    } else {
      await runSummaryAnalysis();
    }
  }, [summaryData, runSummaryAnalysis, runEligibilityCheck]);

  const handleSave = async () => {
    setSaving(true);
    setSaveError("");
    try {
      // If eligibility check already auto-saved, just navigate there
      if (savedTenderIdRef.current) {
        await logActivity("tender_saved", "tender", savedTenderIdRef.current, { title: fields.title });
        navigate(`/tenders/${savedTenderIdRef.current}`);
        return;
      }

      // Fallback: explicit save (e.g. user skipped eligibility check)
      if (!fields.title.trim()) {
        setSaveError("Tender title is required before saving.");
        return;
      }
      const nE = (v?: string) => (!v || !v.trim() ? null : v.trim());
      const nN = (v?: string) => (v && !isNaN(Number(v)) ? Number(v) : null);

      const rowPayload = {
        title: fields.title.trim(),
        reference_no: nE(fields.reference_no),
        description: nE(fields.description),
        authority_name: nE(fields.authority_name),
        authority_type: nE(fields.authority_type),
        state: nE(fields.state),
        district: nE(fields.district),
        estimated_value: nN(fields.estimated_value),
        emd_amount: nN(fields.emd_amount),
        tender_fee: nN(fields.tender_fee),
        published_date: nE(fields.published_date),
        bid_end_date: nE(fields.bid_end_date),
        eligibility_criteria: nE(fields.eligibility_criteria),
        required_turnover: nN(fields.required_turnover),
        required_experience_years: nN(fields.required_experience_years),
        ai_eligibility: eligibilityData,
        ai_summary: summaryData ? JSON.stringify(summaryData) : null,
        status: "draft" as const,
      };

      const dupSave = await findExistingLibraryDuplicate(fields, mainFiles.length ? [mainFiles[0]] : []);
      if (dupSave) {
        const { error: upErr } = await supabase.from("tenders").update(rowPayload).eq("id", dupSave.id);
        if (upErr) throw upErr;
        savedTenderIdRef.current = dupSave.id;
        setDuplicateInfo({ id: dupSave.id, title: dupSave.title, reason: dupSave.reason });
        await logActivity("tender_saved", "tender", dupSave.id, { title: fields.title, merged_into_duplicate: true });
        navigate(`/tenders/${dupSave.id}`);
        return;
      }

      const { data: tender, error: tErr } = await supabase.from("tenders").insert([rowPayload]).select().single();
      if (tErr) throw tErr;

      savedTenderIdRef.current = tender.id as string;

      for (const file of [...mainFiles, ...supportFiles]) {
        try {
          const ext = file.name.split(".").pop();
          const path = `tenders/${uuidv4()}.${ext}`;
          const { error: upErr } = await supabase.storage.from("tender-documents").upload(path, file);
          if (upErr) throw upErr;
          const { data: urlData } = supabase.storage.from("tender-documents").getPublicUrl(path);
          const struct = docStructures[file.name];
          const docSum = docSummaries[file.name] || { sections: [] };
          await supabase.from("tender_documents").insert([{
            tender_id: tender.id,
            file_name: file.name,
            public_url: urlData?.publicUrl,
            storage_path: path,
            file_type: ext,
            file_size: file.size,
            ai_summary: { ...docSum, tables: struct?.tables || [], pages: struct?.pages || 0 },
            ai_summary_at: new Date().toISOString(),
          }]);
        } catch (e: unknown) {
          console.error(`Failed to attach ${file.name}:`, e);
        }
      }

      await logActivity("tender_saved", "tender", tender.id as string, { title: fields.title });
      navigate(`/tenders/${tender.id}`);
    } catch (err: unknown) {
      setSaveError(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setSaving(false);
    }
  };

  const overdue = isOverdue(fields.bid_end_date);
  const llmDebug = (() => {
    try {
      return getLLMDebugInfo();
    } catch {
      return null;
    }
  })();

  const allLocalFiles = [...mainFiles, ...supportFiles];

  return (
    <>
      <AlertDialog
        open={nonTenderDialogOpen}
        onOpenChange={(open) => {
          setNonTenderDialogOpen(open);
          if (!open) setNonTenderDialogMessage("");
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>This does not look like a tender document</AlertDialogTitle>
            <AlertDialogDescription className="text-left">
              {nonTenderDialogMessage ||
                "The main file’s text does not match a typical tender, NIT, or bid package. Upload the correct document to get useful extraction and summary."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel
              type="button"
              onClick={() => {
                setNonTenderDialogOpen(false);
                setMainFiles([]);
                extractionCacheRef.current.clear();
                fileRef.current?.click();
              }}
            >
              Choose a different file
            </AlertDialogCancel>
            <AlertDialogAction
              type="button"
              onClick={() => {
                skipTenderPrecheckRef.current = true;
                setNonTenderDialogOpen(false);
                void runSummaryAnalysis();
              }}
            >
              Analyze anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <style>{tenderDetailsStyles}</style>
      <style>{UPLOAD_CSS}</style>

          {phase === "upload" && (
            <div className="imp-wrap">
              <div className="imp-hero-container">
                <div className="imp-hero-header">
                  <div className="imp-hero-icon">
                    <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <h1 className="imp-hero-title">Upload to TARA AI</h1>
                  <p className="imp-hero-subtitle">
                    Drop your tender document and TARA will extract fields, generate a structured audit report, and check eligibility — all in one go.
                  </p>
                </div>

                <div className="imp-upload-card">
                  <div
                    className={`imp-dropzone ${drag ? "drag" : ""}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDrag(true);
                    }}
                    onDragLeave={() => setDrag(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDrag(false);
                      addFiles(e.dataTransfer.files, "main");
                    }}
                    onClick={() => fileRef.current?.click()}
                  >
                    <input
                      ref={fileRef}
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xls,.xlsx"
                      style={{ display: "none" }}
                      onChange={(e) => addFiles(e.target.files, "main")}
                    />
                    <div className="imp-drop-icon">
                      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                        <polyline points="14 2 14 8 20 8" />
                      </svg>
                    </div>
                    <div className="imp-drop-title">Drop tender document here</div>
                    <div className="imp-drop-sub">or click to browse — main NIT / tender file</div>
                    <div className="imp-drop-formats">
                      <span className="imp-drop-format">PDF</span>
                      <span className="imp-drop-format">DOCX</span>
                      <span className="imp-drop-format">DOC</span>
                      <span className="imp-drop-format">XLS</span>
                      <span className="imp-drop-format">XLSX</span>
                    </div>
                  </div>

                  {mainFiles.map((f, i) => (
                    <div key={`${f.name}-${i}`} className="imp-filechip">
                      <div className="imp-filechip-icon">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                          <polyline points="14 2 14 8 20 8" />
                        </svg>
                      </div>
                      <span className="imp-filechip-name">{f.name}</span>
                      <span className="imp-filechip-size">{fmtBytes(f.size)}</span>
                      <button
                        type="button"
                        className="imp-del"
                        onClick={(e) => {
                          e.stopPropagation();
                          extractionCacheRef.current.delete(fileFingerprint(f));
                          setMainFiles((p) => p.filter((_, j) => j !== i));
                        }}
                      >
                        ×
                      </button>
                    </div>
                  ))}

                  {error && <div className="imp-error">{safe(error)}</div>}

                  <div className="imp-analyze-row">
                    <button type="button" className="imp-btn-primary imp-btn-accent" disabled={!mainFiles.length} onClick={() => void runSummaryAnalysis()}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                      </svg>
                      Analyze with TARA AI
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

      <div className="td-root" style={phase === "upload" ? { display: "none" } : {}}>
        <div className="td-container">
          <button className="td-back" type="button" onClick={() => navigate("/")}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            Back to Dashboard
          </button>

          {(phase === "summary-ready" || phase === "results") && summaryData && (
            <>
              {error && (
                <div className="imp-error" style={{ marginBottom: 16 }}>
                  {safe(error)}
                </div>
              )}
              {duplicateInfo && (
                <div
                  className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm shadow-sm"
                  role="status"
                >
                  <p className="font-semibold text-foreground">This tender is already in your library</p>
                  <p className="mt-1 text-muted-foreground">
                    {duplicateInfo.reason === "reference" || duplicateInfo.reason === "reference_normalized"
                      ? "We matched the same reference number as an existing saved tender."
                      : duplicateInfo.reason === "title_date"
                        ? "We matched the same tender title and bid end date as an existing record."
                        : "We matched the same main file name and size as a previous upload."}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground line-clamp-2" title={duplicateInfo.title}>
                    <span className="font-medium text-foreground">Saved record:</span> {duplicateInfo.title}
                  </p>
                  <div className="mt-3">
                    <Link
                      to={`/tenders/${duplicateInfo.id}`}
                      className="inline-flex items-center justify-center rounded-lg bg-amber-600 px-4 py-2 text-sm font-bold text-white shadow transition-colors hover:bg-amber-700"
                    >
                      Open saved tender
                    </Link>
                  </div>
                </div>
              )}
              <div className="space-y-6">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">AI tender workspace</p>
                  <p className="mt-1 max-w-xl text-sm text-slate-600">
                    Review the extracted overview, audit report, and eligibility — same layout as your saved tender detail page.
                  </p>
                </div>

                <div className="overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm">
                  <div className="relative border-b border-border/40 bg-gradient-to-r from-primary/[0.06] via-accent/[0.08] to-primary/[0.06] px-5 py-4 sm:px-6">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-gold shadow-glow-gold">
                          <Sparkles className="h-5 w-5 text-accent-foreground" aria-hidden />
                        </div>
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tender overview</p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {duplicateInfo ? "Matched an existing library record" : "New analysis — edit fields below before saving"}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1.5 self-start rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wide",
                          duplicateInfo ? "border-amber-500/40 bg-amber-500/10 text-amber-800" : "border-border bg-muted/50 text-muted-foreground",
                        )}
                      >
                        {duplicateInfo ? "Existing" : "+ New"}
                      </span>
                    </div>
                  </div>
                  <div className="space-y-4 p-5 sm:p-6 lg:p-8">
                    <div className="flex flex-wrap items-center gap-2">
                      {(phase === "results" || librarySaved) && (
                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold uppercase tracking-wide",
                            "border-success/30 bg-success/10 text-success",
                          )}
                        >
                          <Database className="h-3.5 w-3.5 opacity-80" aria-hidden />
                          In Supabase
                        </span>
                      )}
                      {overdue && (
                        <span className="inline-flex items-center gap-1 rounded-lg border border-destructive/20 bg-destructive/10 px-2.5 py-1 text-[11px] font-bold text-destructive">
                          <Clock className="h-3 w-3" /> Deadline passed
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-xs text-muted-foreground">Ref: {fields.reference_no || "—"}</p>
                    <h1 className="font-display text-xl font-bold leading-snug text-foreground lg:text-2xl">
                      {fields.title || mainFiles[0]?.name || "Tender"}
                    </h1>
                    <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                      <span className="inline-flex min-w-0 items-center gap-2">
                        <Building2 className="h-4 w-4 shrink-0 opacity-70" />
                        <span className="truncate">{fields.authority_name || "—"}</span>
                      </span>
                      {(fields.state || fields.district) && (
                        <span className="inline-flex min-w-0 items-center gap-2">
                          <MapPin className="h-4 w-4 shrink-0 opacity-70" />
                          <span>{[fields.district, fields.state].filter(Boolean).join(", ")}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div className="glass-card rounded-2xl border border-border/50 p-5">
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-muted p-2.5">
                        <IndianRupee className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Estimated value</p>
                        <p className="mt-0.5 text-sm font-semibold text-card-foreground">{fmtMoneyDisplay(fields.estimated_value)}</p>
                      </div>
                    </div>
                  </div>
                  <div className="glass-card rounded-2xl border border-border/50 p-5">
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-muted p-2.5">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">EMD</p>
                        <p className="mt-0.5 text-sm font-semibold text-card-foreground">{fmtMoneyDisplay(fields.emd_amount)}</p>
                      </div>
                    </div>
                  </div>
                  <div className="glass-card rounded-2xl border border-border/50 p-5">
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-muted p-2.5">
                        <FileText className="h-4 w-4 text-muted-foreground" />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Tender fee</p>
                        <p className="mt-0.5 text-sm font-semibold text-card-foreground">{fmtMoneyDisplay(fields.tender_fee)}</p>
                      </div>
                    </div>
                  </div>
                  <div className={cn("glass-card rounded-2xl border border-border/50 p-5", overdue && "border-destructive/30")}>
                    <div className="flex items-center gap-3">
                      <div className="rounded-xl bg-muted p-2.5">
                        <Calendar className={cn("h-4 w-4 text-muted-foreground", overdue && "text-destructive")} />
                      </div>
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Bid end date</p>
                        <p className={cn("mt-0.5 text-sm font-semibold", overdue ? "text-destructive" : "text-card-foreground")}>
                          {fmtDate(fields.bid_end_date)}
                        </p>
                        {overdue && <p className="mt-1 text-xs text-destructive">Deadline passed</p>}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <Tabs
                value={importTab}
                onValueChange={(v) => setImportTab(v as "summary" | "eligibility")}
                className="w-full"
              >
                <TabsList className="grid h-11 w-full grid-cols-2 gap-1 rounded-xl border border-border/50 bg-muted/40 p-1.5">
                  <TabsTrigger
                    value="summary"
                    className="rounded-lg gap-2 text-sm font-semibold data-[state=active]:bg-card data-[state=active]:shadow-sm"
                  >
                    <FileText className="h-4 w-4 shrink-0 opacity-70" />
                    Tender summary
                  </TabsTrigger>
                  <TabsTrigger
                    value="eligibility"
                    className="rounded-lg gap-2 text-sm font-semibold data-[state=active]:bg-card data-[state=active]:shadow-sm"
                  >
                    <ShieldCheck className="h-4 w-4 shrink-0 opacity-70" />
                    Eligibility check
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="summary" className="mt-4 space-y-4 focus-visible:outline-none">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">AI audit report</p>
                  <p className="text-xs text-muted-foreground">
                    After analysis, files are saved to your library when possible. Run <span className="font-semibold text-foreground">Check Eligibility</span> in the next tab, or <span className="font-semibold text-foreground">Save tender</span> to open the record.
                  </p>
                  <div className="overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm">
                    <TenderAuditReportView
                      sections={summaryData.sections}
                      titleLabel={fields.title?.trim() || mainFiles[0]?.name || "Tender package"}
                      referenceLabel={fields.reference_no?.trim() || undefined}
                      raw={summaryData.raw}
                    />
                  </div>
                </TabsContent>
                <TabsContent value="eligibility" className="mt-4 space-y-4 focus-visible:outline-none">
              <div className="td-card">
                <div className="td-card-header">
                  <div className="td-card-icon">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2">
                      <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                    </svg>
                  </div>
                  <span className="td-card-title">Eligibility Check</span>
                  {eligibilityData && eligibilityLoadedFromDbAt && (
                    <span
                      style={{
                        marginLeft: 10,
                        fontSize: 10,
                        fontWeight: 700,
                        letterSpacing: "0.04em",
                        textTransform: "uppercase",
                        color: "#0f766e",
                        background: "rgba(20,184,166,0.12)",
                        border: "1px solid rgba(20,184,166,0.3)",
                        padding: "4px 8px",
                        borderRadius: 999,
                      }}
                      title={new Date(eligibilityLoadedFromDbAt).toLocaleString("en-IN")}
                    >
                      Loaded from DB · {new Date(eligibilityLoadedFromDbAt).toLocaleDateString("en-IN")}
                    </span>
                  )}
                  {company?.company_name && (
                    <span style={{ fontSize: 11, color: "#94a3b8", marginLeft: "auto" }}>
                      vs. <strong style={{ color: "#374151" }}>{String(company.company_name)}</strong>
                    </span>
                  )}
                  <a href="/company" style={{ fontSize: 11, color: "#0284c7", marginLeft: 10, textDecoration: "none", fontWeight: 600 }}>
                    Edit Profile →
                  </a>
                </div>
                <div className="td-card-body">
                  {phase === "summary-ready" ? (
                    /* ── No eligibility yet — show CTA ── */
                    <div style={{ textAlign: "center", padding: "28px 16px" }}>
                      <p style={{ fontSize: 13, color: "#475569", marginBottom: 16, lineHeight: 1.6, maxWidth: 520, margin: "0 auto 16px" }}>
                        The tender is already in your library after analysis. Review the <strong>Tender summary</strong> tab, then run the check below to record an eligibility verdict on the same record.
                      </p>
                      <button
                        type="button"
                        className="mb-3 text-sm font-semibold text-primary underline-offset-2 hover:underline"
                        onClick={() => setImportTab("summary")}
                      >
                        Open Tender summary tab
                      </button>
                      <button
                        type="button"
                        onClick={() => void runEligibilityCheck(false)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 10,
                          padding: "13px 28px",
                          borderRadius: 8,
                          border: "none",
                          background: "#0284c7",
                          color: "#fff",
                          fontSize: 14,
                          fontWeight: 700,
                          fontFamily: "inherit",
                          cursor: "pointer",
                          boxShadow: "0 2px 8px rgba(2,132,199,0.25)",
                        }}
                      >
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                        </svg>
                        Run eligibility check in TARA
                      </button>
                      {llmDebug && (
                        <p style={{ fontSize: 11, color: "#94a3b8", marginTop: 12 }}>
                          {llmDebug.provider} / {llmDebug.model}
                        </p>
                      )}
                    </div>
                  ) : eligibilityData ? (
                  <>
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
                    <button
                      type="button"
                      onClick={() => void runEligibilityCheck(true)}
                      disabled={phase === "checking-eligibility"}
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 8,
                        padding: "10px 18px",
                        borderRadius: 8,
                        border: "none",
                        background: "#0f172a",
                        color: "#fff",
                        fontSize: 13,
                        fontWeight: 700,
                        fontFamily: "inherit",
                        cursor: "pointer",
                      }}
                    >
                      ↻ Re-check Eligibility
                    </button>
                    {llmDebug && (
                      <span style={{ fontSize: 11, color: "#64748b" }}>
                        LLM: {llmDebug.provider} / {llmDebug.model}
                      </span>
                    )}
                  </div>

                  {(() => {
                    const r = eligibilityData;
                    const verdictConfig = {
                      eligible: { label: "Eligible", bg: "rgba(22,163,74,0.08)", border: "rgba(22,163,74,0.25)", color: "#15803d" },
                      partial: { label: "Partially Eligible", bg: "rgba(234,179,8,0.08)", border: "rgba(234,179,8,0.3)", color: "#a16207" },
                      "not-eligible": { label: "Not Eligible", bg: "rgba(220,38,38,0.07)", border: "rgba(220,38,38,0.2)", color: "#b91c1c" },
                      unknown: { label: "Unknown", bg: "rgba(100,116,139,0.07)", border: "#e2e8f0", color: "#64748b" },
                    }[r.verdict];
                    const passedCount = r.checks.filter((c) => c.pass === true).length;
                    return (
                      <>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: 12,
                            padding: "14px 18px",
                            borderRadius: 10,
                            background: verdictConfig.bg,
                            border: `1px solid ${verdictConfig.border}`,
                            marginBottom: 12,
                          }}
                        >
                          <div style={{ flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4, flexWrap: "wrap" }}>
                              <span style={{ fontSize: 15, fontWeight: 700, color: verdictConfig.color }}>
                                {r.verdict === "eligible" ? "TARA verified: Eligible ✅" : verdictConfig.label}
                              </span>
                              <span style={{ fontSize: 11, color: verdictConfig.color, opacity: 0.85 }}>
                                {passedCount}/{r.checks.length} criteria met
                              </span>
                            </div>
                            <p style={{ fontSize: 12, color: "#374151", lineHeight: 1.6, margin: 0 }}>{r.summary}</p>
                          </div>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {r.checks.map((c) => {
                            const ok = c.pass === true;
                            const unk = c.pass === "unknown";
                            const icon = ok ? "✓" : unk ? "?" : "✗";
                            const col = ok ? "#16a34a" : unk ? "#64748b" : "#dc2626";
                            const bg = ok ? "rgba(22,163,74,0.03)" : unk ? "rgba(100,116,139,0.04)" : "rgba(220,38,38,0.03)";
                            return (
                              <div
                                key={c.criterion}
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "24px 1fr auto",
                                  alignItems: "start",
                                  gap: 10,
                                  padding: "10px 14px",
                                  borderRadius: 8,
                                  border: "1px solid #f1f5f9",
                                  background: bg,
                                }}
                              >
                                <span style={{ fontSize: 16, color: col, paddingTop: 1 }}>{icon}</span>
                                <div>
                                  <div style={{ fontSize: 13, fontWeight: 600, color: "#0f172a", marginBottom: 2 }}>{c.criterion}</div>
                                  {c.note && <div style={{ fontSize: 11, color: "#64748b", lineHeight: 1.5 }}>{c.note}</div>}
                                </div>
                                <div style={{ textAlign: "right", fontSize: 11, flexShrink: 0 }}>
                                  <div style={{ color: col, fontWeight: 600, marginBottom: 2 }}>Yours: {c.yours}</div>
                                  <div style={{ color: "#94a3b8" }}>Required: {c.required}</div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </>
                    );
                  })()}
                  </>
                  ) : null}
                </div>
              </div>
                </TabsContent>
              </Tabs>

              <div className="td-card">
                <div className="td-card-header">
                  <div className="td-card-icon">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2">
                      <rect x="2" y="7" width="20" height="14" rx="2" />
                      <path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
                    </svg>
                  </div>
                  <span className="td-card-title">Authority Details</span>
                </div>
                <div className="td-card-body">
                  <div className="td-info-grid">
                    <div>
                      <div className="td-info-label">Authority Name</div>
                      <div className="td-info-value">{fields.authority_name || "—"}</div>
                    </div>
                    <div>
                      <div className="td-info-label">Authority Type</div>
                      <div className="td-info-value">{fields.authority_type || "—"}</div>
                    </div>
                    <div>
                      <div className="td-info-label">State</div>
                      <div className="td-info-value">{fields.state || "—"}</div>
                    </div>
                    <div>
                      <div className="td-info-label">District</div>
                      <div className="td-info-value">{fields.district || "—"}</div>
                    </div>
                  </div>
                </div>
              </div>

              {fields.description && (
                <div className="td-card">
                  <div className="td-card-header">
                    <div className="td-card-icon">
                      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2">
                        <line x1="17" y1="10" x2="3" y2="10" />
                        <line x1="21" y1="6" x2="3" y2="6" />
                        <line x1="21" y1="14" x2="3" y2="14" />
                        <line x1="17" y1="18" x2="3" y2="18" />
                      </svg>
                    </div>
                    <span className="td-card-title">Description</span>
                  </div>
                  <div className="td-card-body">
                    <p className="td-prose">{fields.description}</p>
                  </div>
                </div>
              )}

              <div className="td-card">
                <div className="td-card-header">
                  <div className="td-card-icon">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                    </svg>
                  </div>
                  <span className="td-card-title">Documents</span>
                  {allLocalFiles.length > 0 && (
                    <span style={{ marginLeft: 12, fontSize: 12, color: "#94a3b8" }}>
                      {allLocalFiles.length} file{allLocalFiles.length !== 1 ? "s" : ""}
                    </span>
                  )}
                  <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
                    <input
                      ref={supRef}
                      type="file"
                      multiple
                      accept=".pdf,.doc,.docx,.xls,.xlsx"
                      style={{ display: "none" }}
                      onChange={(e) => {
                        addFiles(e.target.files, "support");
                        if (supRef.current) supRef.current.value = "";
                      }}
                    />
                    <button
                      type="button"
                      className="td-doc-btn"
                      onClick={() => supRef.current?.click()}
                    >
                      + Add Document
                    </button>
                  </div>
                </div>
                <div className="td-card-body">
                  <p style={{ fontSize: 12, color: "#64748b", marginBottom: 12 }}>
                    Add or remove files, then use <strong>Re-check Eligibility</strong> above. PDF text is cached after the first read; the model still re-summarizes and re-checks each time so results can improve on a second run.
                  </p>
                  <div className="td-doc-list">
                    {mainFiles.map((f, i) => (
                      <div key={`m-${i}`} className="td-doc-entry">
                        <div className="td-doc-item">
                          <div className="td-doc-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="1.8">
                              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                              <polyline points="14 2 14 8 20 8" />
                            </svg>
                          </div>
                          <span className="td-doc-name">{f.name}</span>
                          <span className="td-doc-ext">main</span>
                          <div className="td-doc-actions">
                            <button
                              type="button"
                              className="td-doc-btn"
                              style={{ color: "#dc2626", borderColor: "rgba(220, 38, 38, 0.2)" }}
                              onClick={() => {
                                extractionCacheRef.current.delete(fileFingerprint(f));
                                setMainFiles((p) => p.filter((_, j) => j !== i));
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                    {supportFiles.map((f, i) => (
                      <div key={`s-${i}`} className="td-doc-entry">
                        <div className="td-doc-item">
                          <div className="td-doc-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="1.8">
                              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                              <polyline points="14 2 14 8 20 8" />
                            </svg>
                          </div>
                          <span className="td-doc-name">{f.name}</span>
                          <span className="td-doc-ext">support</span>
                          <div className="td-doc-actions">
                            <button
                              type="button"
                              className="td-doc-btn"
                              style={{ color: "#dc2626", borderColor: "rgba(220, 38, 38, 0.2)" }}
                              onClick={() => {
                                extractionCacheRef.current.delete(fileFingerprint(f));
                                setSupportFiles((p) => p.filter((_, j) => j !== i));
                              }}
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="td-card">
                <div className="td-card-header">
                  <div className="td-card-icon">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </div>
                  <span className="td-card-title">Edit before saving</span>
                </div>
                <div className="td-card-body">
                  <div className="imp-field">
                    <label>Tender title</label>
                    <input className="imp-input" name="title" value={fields.title} onChange={handleChange} />
                  </div>
                  <div className="imp-grid-2">
                    <div className="imp-field">
                      <label>Reference no.</label>
                      <input className="imp-input" name="reference_no" value={fields.reference_no} onChange={handleChange} />
                    </div>
                    <div className="imp-field">
                      <label>Bid end date</label>
                      <input className="imp-input" type="date" name="bid_end_date" value={fields.bid_end_date} onChange={handleChange} />
                    </div>
                  </div>
                  <div className="imp-grid-2">
                    <div className="imp-field">
                      <label>Estimated value (₹)</label>
                      <input className="imp-input" name="estimated_value" value={fields.estimated_value} onChange={handleChange} />
                    </div>
                    <div className="imp-field">
                      <label>EMD (₹)</label>
                      <input className="imp-input" name="emd_amount" value={fields.emd_amount} onChange={handleChange} />
                    </div>
                  </div>
                  <div className="imp-field">
                    <label>Eligibility criteria (extracted)</label>
                    <textarea className="imp-textarea" name="eligibility_criteria" value={fields.eligibility_criteria} onChange={handleChange} />
                  </div>
                </div>
              </div>

              {saveError && (
                <div className="imp-error" style={{ marginBottom: 12 }}>
                  {saveError}
                </div>
              )}

              <div style={{ display: "flex", gap: 12, justifyContent: "flex-end", flexWrap: "wrap", paddingTop: 8 }}>
                <button
                  type="button"
                  className="td-doc-btn"
                  onClick={() => {
                    setPhase("upload");
                    setSummaryData(null);
                    setEligibilityData(null);
                    setEligibilityLoadedFromDbAt(null);
                    analysisTextRef.current = null;
                    savedTenderIdRef.current = null;
                    setLibrarySaved(false);
                    setDuplicateInfo(null);
                    setImportTab("summary");
                  }}
                >
                  Upload different files
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={saving}
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 8,
                    padding: "10px 22px",
                    borderRadius: 8,
                    border: "none",
                    background: "#15803d",
                    color: "#fff",
                    fontSize: 13,
                    fontWeight: 700,
                    cursor: saving ? "wait" : "pointer",
                    fontFamily: "inherit",
                    opacity: saving ? 0.75 : 1,
                  }}
                >
                  {saving ? (
                    <>
                      <div className="imp-spinner" style={{ borderTopColor: "#fff", borderColor: "rgba(255,255,255,0.25)" }} />
                      Saving…
                    </>
                  ) : (
                    "Save tender"
                  )}
                </button>
              </div>
            </>
          )}
        </div>
      </div>

      {(phase === "analyzing" || phase === "checking-eligibility") && (
        <div className="imp-loader-overlay" role="status" aria-live="polite" aria-busy="true">
          <div className="imp-loader-inner">
            <div className="imp-loader-pulse" />
            <div className="imp-loader-title">
              {phase === "checking-eligibility" ? "Eligibility check" : "Tender analysis"}
            </div>
            <div className="imp-loader-msg" key={loaderMsgIdx}>
              {LOADER_MESSAGES[loaderMsgIdx]}
            </div>
            <p className="imp-loader-sub">{analysisLabel}</p>
            {phase === "checking-eligibility" ? (
              <p className="imp-loader-sub" style={{ marginTop: 10 }}>
                Comparing your company profile against tender requirements…
              </p>
            ) : isOllamaEnabled() ? (
              <p className="imp-loader-sub" style={{ marginTop: 10, padding: "0 8px" }}>
                Scanned PDFs go through OCR first; large files can take several minutes on a local Ollama model.
              </p>
            ) : (
              <p className="imp-loader-sub" style={{ marginTop: 10 }}>
                Extracting fields and generating summary via Groq…
              </p>
            )}
            <div className="imp-loader-dots" aria-hidden>
              <span className="imp-loader-dot" />
              <span className="imp-loader-dot" />
              <span className="imp-loader-dot" />
            </div>
            <div className="imp-loader-bar-wrap">
              <div className="imp-loader-bar-fill" style={{ width: `${Math.max(8, analysisProgress)}%` }} />
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default ImportTender;

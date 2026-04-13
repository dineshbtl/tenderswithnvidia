import { useEffect, useState, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient"; 

import { extractDocumentText, extractDocumentTextFromBuffer, summarizeDocument, checkTenderEligibility, type SummarySection, type EligibilityResult, extractTextWithDocling } from "../lib/groqSummarize";
import { getLLMDebugInfo, isOllamaEnabled } from "../lib/llmClient";

interface Document {
  id: string;
  file_name: string;
  public_url: string;
  file_type?: string;
  file_size?: number;
  storage_path?: string;
  ai_summary?: { 
    sections: SummarySection[]; 
    tables?: Array<{ caption: string; data: string[][] }>;
    pages?: number;
  } | null;
  ai_summary_at?: string | null;
}

interface Tender {
  id: string;
  title: string;
  reference_no: string;
  description: string;
  authority_name: string;
  authority_type: string;
  state: string;
  district: string;
  estimated_value: number;
  emd_amount: number;
  tender_fee: number;
  bid_end_date: string;
  published_date: string;
  status: string;
  eligibility_criteria: string;
  required_turnover: number;
  required_experience_years: number;
  ai_eligibility: EligibilityResult | null;
  tender_documents: Document[];
}

interface CompanyProfile {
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

const verdictFromChecks = (checks: { pass: boolean }[]): EligibilityResult["verdict"] => {
  if (!checks.length) return "unknown";
  const passed = checks.filter((c) => c.pass).length;
  if (passed === checks.length) return "eligible";
  if (passed === 0) return "not-eligible";
  return "partial";
};

const styles = `
  @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .td-root {
    font-family: 'IBM Plex Sans', -apple-system, sans-serif;
    min-height: 100vh;
    background: #f1f5f9;
    color: #1e293b;
    padding: 0 0 80px;
  }

  .td-container {  margin: 0 auto; padding: 0 24px; }

  .td-back {
    display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 500;
    color: #64748b; background: none; border: none; cursor: pointer; padding: 12px 0 24px;
    font-family: inherit; transition: color 0.15s;
  }
  .td-back:hover { color: #0369a1; }

  /* Hero — corporate header */
  .td-hero {
    background: linear-gradient(180deg, #0f172a 0%, #1e293b 100%);
    color: #f8fafc;
    padding: 32px 36px 36px;
    margin: 0 -24px 24px;
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }

  .td-hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }

  .td-ref {
    font-family: 'IBM Plex Mono', monospace;
    font-size: 11px; letter-spacing: 0.08em; color: #94a3b8;
    background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
    padding: 4px 10px; border-radius: 4px; display: inline-block; margin-bottom: 12px;
  }

  .td-title { font-size: 22px; font-weight: 700; line-height: 1.3; color: #f8fafc; margin-bottom: 12px; letter-spacing: -0.02em; }

  .td-meta { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; font-size: 13px; color: #94a3b8; }
  .td-meta-item { display: flex; align-items: center; gap: 6px; }
  .td-meta-item svg { flex-shrink: 0; opacity: 0.8; }

  .td-status {
    display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600;
    letter-spacing: 0.06em; text-transform: uppercase; padding: 6px 12px; border-radius: 4px;
    background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12);
  }
  .td-status::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
  .td-status-active    { color: #86efac; }
  .td-status-closed     { color: #fca5a5; }
  .td-status-draft      { color: #94a3b8; }
  .td-status-pending    { color: #fde047; }
  .td-status-cancelled  { color: #fdba74; }
  .td-status-default    { color: #94a3b8; }

  /* KPI strip */
  .td-kpis {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 1px;
    background: #cbd5e1; border-radius: 6px; overflow: hidden; margin-bottom: 24px;
  }
  @media (max-width: 640px) { .td-kpis { grid-template-columns: repeat(2, 1fr); } }

  .td-kpi { background: #fff; padding: 18px 20px; border: 1px solid #e2e8f0; }
  .td-kpi-label { font-size: 10px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: #64748b; margin-bottom: 6px; }
  .td-kpi-value-sm { font-size: 15px; font-weight: 700; color: #0f172a; }
  .td-kpi-sub { font-size: 11px; color: #94a3b8; margin-top: 2px; }
  .td-kpi-danger .td-kpi-value-sm { color: #dc2626; }

  /* Cards */
  .td-card {
    background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden;
    margin-bottom: 16px; box-shadow: 0 1px 2px rgba(0,0,0,0.04);
  }

  .td-card-header {
    display: flex; align-items: center; gap: 12px; padding: 14px 20px;
    border-bottom: 1px solid #e2e8f0; background: #f8fafc;
  }

  .td-card-icon {
    width: 28px; height: 28px; border-radius: 4px; background: #0f172a;
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .td-card-icon svg { stroke: #f8fafc; }

  .td-card-title { font-size: 12px; font-weight: 600; color: #334155; letter-spacing: 0.03em; }

  .td-card-body { padding: 20px 24px; }

  .td-prose { font-size: 14px; color: #475569; line-height: 1.7; white-space: pre-wrap; }

  .td-info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px 24px; }
  .td-info-label { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: #64748b; margin-bottom: 4px; }
  .td-info-value { font-size: 14px; font-weight: 500; color: #0f172a; }

  /* Eligibility verdict — prominent corporate block */
  .td-eligibility-verdict {
    display: grid; grid-template-columns: auto 1fr; gap: 16px; align-items: start;
    padding: 20px 24px; border-radius: 6px; margin-bottom: 16px; border: 1px solid;
  }
  .td-eligibility-verdict.eligible       { background: #f0fdf4; border-color: #bbf7d0; }
  .td-eligibility-verdict.partial       { background: #fffbeb; border-color: #fde68a; }
  .td-eligibility-verdict.not-eligible   { background: #fef2f2; border-color: #fecaca; }
  .td-eligibility-verdict.unknown        { background: #f8fafc; border-color: #e2e8f0; }

  .td-eligibility-badge {
    font-size: 13px; font-weight: 700; padding: 8px 14px; border-radius: 4px;
    white-space: nowrap; text-align: center;
  }
  .td-eligibility-badge.eligible       { background: #16a34a; color: #fff; }
  .td-eligibility-badge.partial        { background: #ca8a04; color: #fff; }
  .td-eligibility-badge.not-eligible   { background: #dc2626; color: #fff; }
  .td-eligibility-badge.unknown        { background: #64748b; color: #fff; }

  .td-eligibility-summary { font-size: 13px; color: #475569; line-height: 1.6; }

  .td-eligibility-criteria { display: flex; flex-direction: column; gap: 8px; }
  .td-criterion-row {
    display: grid; grid-template-columns: 24px 1fr auto; gap: 12px; align-items: start;
    padding: 12px 14px; border-radius: 4px; border: 1px solid #e2e8f0; font-size: 13px;
  }
  .td-criterion-row.pass { background: #f0fdf4; border-color: #bbf7d0; }
  .td-criterion-row.fail { background: #fef2f2; border-color: #fecaca; }

  /* Documents */
  .td-doc-list { display: flex; flex-direction: column; gap: 10px; }
  .td-doc-entry { border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; background: #fff; }
  .td-doc-entry:has(.td-doc-preview-panel) { border-color: #94a3b8; }
  .td-doc-item { display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: #f8fafc; }
  .td-doc-icon { width: 36px; height: 36px; border-radius: 4px; background: #e2e8f0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .td-doc-name { flex: 1; font-size: 13px; font-weight: 600; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .td-doc-ext { font-family: 'IBM Plex Mono', monospace; font-size: 10px; font-weight: 600; text-transform: uppercase; padding: 2px 6px; border-radius: 4px; background: #e2e8f0; color: #475569; }
  .td-doc-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .td-doc-btn {
    display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; font-family: inherit;
    padding: 6px 12px; border-radius: 4px; border: 1px solid #cbd5e1; background: #fff; color: #475569;
    cursor: pointer; text-decoration: none; transition: all 0.12s; white-space: nowrap;
  }
  .td-doc-btn:hover { background: #f1f5f9; border-color: #94a3b8; color: #0f172a; }
  .td-doc-btn-preview { background: #0f172a; border-color: #0f172a; color: #fff; }
  .td-doc-btn-preview:hover { background: #1e293b; }
  .td-doc-btn-preview.active { background: #0369a1; border-color: #0369a1; }
  .td-doc-btn-summarize { background: #0f172a; border-color: #0f172a; color: #fff; }
  .td-doc-btn-summarize:hover { background: #1e293b; }
  .td-doc-btn-summarize.active { background: #0369a1; border-color: #0369a1; }
  .td-doc-btn-summarize.loading { opacity: 0.7; cursor: wait; pointer-events: none; }

  .td-doc-preview-panel { border-top: 1px solid #e2e8f0; background: #0f172a; }
  .td-doc-preview-iframe { width: 100%; height: 560px; border: none; display: block; }
  .td-doc-preview-img { display: block; max-width: 100%; max-height: 560px; margin: 0 auto; object-fit: contain; padding: 16px; }
  .td-doc-preview-unsupported { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 48px; color: #94a3b8; text-align: center; }
  .td-no-docs { text-align: center; padding: 32px; color: #64748b; font-size: 14px; }

  .td-summary-panel { border-top: 1px solid #e2e8f0; background: linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%); padding: 24px 28px 28px; }
  .td-summary-header { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
  .td-summary-badge { font-size: 10px; font-weight: 700; letter-spacing: 0.1em; color: #0369a1; background: #e0f2fe; padding: 5px 12px; border-radius: 4px; border: 1px solid #bae6fd; }
  .td-summary-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media (max-width: 700px) { .td-summary-grid { grid-template-columns: 1fr; } }
  .td-summary-section { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04); }
  .td-summary-section-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #0369a1; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; gap: 8px; }
  .td-summary-section-body { font-size: 14px; color: #334155; line-height: 1.75; white-space: pre-wrap; }
  .it-synopsis-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
  .it-synopsis-item { padding: 12px 14px; background: #fff; border: 1px solid #e2e8f0; border-radius: 6px; display: flex; flex-direction: column; gap: 6px; }
  .it-synopsis-key { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.06em; }
  .it-synopsis-val { font-size: 14px; font-weight: 600; color: #0f172a; line-height: 1.4; }
  .it-synopsis-val.highlight { color: #0369a1; font-size: 15px; font-weight: 700; }
  .it-date-row { display: flex; justify-content: space-between; padding: 8px 12px; background: #fff; border: 1px solid #e2e8f0; border-radius: 4px; margin-bottom: 6px; }
  .it-date-event { font-size: 12px; font-weight: 600; color: #334155; }
  .it-date-val { font-size: 12px; font-weight: 600; color: #0369a1; }
  .it-bullet-list { list-style: none; }
  .it-bullet-item { display: flex; gap: 8px; padding: 6px 0; font-size: 13px; color: #475569; line-height: 1.5; }
  .it-bullet-dot { color: #0369a1; font-weight: 700; }

  .td-summary-loading { display: flex; align-items: center; gap: 10px; padding: 12px 0; color: #64748b; font-size: 13px; }
  .td-summary-spinner { width: 16px; height: 16px; border: 2px solid #e2e8f0; border-top-color: #0369a1; border-radius: 50%; animation: td-spin 0.7s linear infinite; flex-shrink: 0; }
  @keyframes td-spin { to { transform: rotate(360deg); } }
  .td-summary-error { display: flex; gap: 10px; padding: 12px 16px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 4px; color: #dc2626; font-size: 13px; }

  .td-loading { display: flex; flex-direction: column; gap: 16px; }
  .td-skel { background: linear-gradient(90deg, #e2e8f0 25%, #cbd5e1 50%, #e2e8f0 75%); background-size: 200% 100%; border-radius: 6px; animation: td-shimmer 1.4s infinite; }
  @keyframes td-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

  @media (max-width: 640px) {
    .td-hero { padding: 24px 20px; margin: 0 -24px 20px; }
    .td-title { font-size: 18px; }
    .td-info-grid { grid-template-columns: 1fr; }
    .td-card-body { padding: 16px 20px; }
  }
`;

const fmt = (n: number) =>
  n != null ? `₹${Number(n).toLocaleString("en-IN")}` : "—";

const fmtDate = (d: string) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" }) : "—";

const isOverdue = (d: string) => d && new Date(d) < new Date();

const statusClass = (status: string) => {
  const s = status?.toLowerCase();
  if (s === "active" || s === "open") return "td-status td-status-active";
  if (s === "closed") return "td-status td-status-closed";
  if (s === "draft") return "td-status td-status-draft";
  if (s === "pending") return "td-status td-status-pending";
  if (s === "cancelled") return "td-status td-status-cancelled";
  return "td-status td-status-default";
};

const getFileExt = (filename: string) =>
  filename?.split(".").pop()?.toLowerCase() || "";

const isViewable = (ext: string) =>
  ["pdf", "png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "doc", "docx"].includes(ext);

const isImage = (ext: string) =>
  ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"].includes(ext);

const InlinePreview = ({ doc }: { doc: Document }) => {
  const ext = getFileExt(doc.file_name);
  const viewable = isViewable(ext);
  const image = isImage(ext);

  return (
    <div className="td-doc-preview-panel">
      {!viewable ? (
        <div className="td-doc-preview-unsupported">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
          </svg>
          <p>Preview not available for <strong style={{color:'#e2e8f0'}}>.{ext.toUpperCase() || "this file type"}</strong>. Please download to view.</p>
        </div>
     ) : image ? (
  <img src={doc.public_url} alt={doc.file_name} className="td-doc-preview-img" />
) : ext === "doc" || ext === "docx" ? (
  <iframe
    src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(
      doc.public_url
    )}`}
    className="td-doc-preview-iframe"
    title={doc.file_name}
  />
) : (
  <iframe
    src={doc.public_url}
    className="td-doc-preview-iframe"
    title={doc.file_name}
  />
)
      }
    </div>
  );
};

/* ── Section icon map ─────────────────────────── */
const SECTION_ICONS: Record<string, string> = {
  "Synopsis":                   "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2",
  "Key Dates":                  "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z",
  "Scope of Work":              "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2",
  "Eligibility — Financial":    "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  "Eligibility — Legal & Compliance": "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z",
  "Eligibility — Technical":    "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  "Equipment & Specifications": "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
};

type SummaryState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; sections: SummarySection[]; cached?: boolean }
  | { status: "error"; message: string };

const SummaryPanel = ({ state, onRegenerate }: { state: SummaryState; onRegenerate?: () => void }) => {
  if (state.status === "loading") {
    return (
      <div className="td-summary-panel">
        <div className="td-summary-loading">
          <div className="td-summary-spinner" />
          Extracting and summarizing document… this may take a few seconds.
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="td-summary-panel">
        <div className="td-summary-error">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>
          {state.message}
        </div>
      </div>
    );
  }

  if (state.status === "done") {
    return (
      <div className="td-summary-panel">
        <div className="td-summary-header">
          <div className="td-summary-badge">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a10 10 0 1 0 10 10H12V2z"/><path d="M12 2a10 10 0 0 1 10 10"/>
            </svg>
            AI Summary
          </div>
          <span className="td-summary-title">Document Summary</span>
          {state.cached && (
            <span style={{ fontSize: 10, color: "#22c55e", background: "rgba(34,197,94,0.08)", border: "1px solid rgba(34,197,94,0.2)", borderRadius: 999, padding: "2px 8px", fontWeight: 600, letterSpacing: "0.06em", marginLeft: 4 }}>
              ✓ Cached
            </span>
          )}
          <span className="td-summary-model" style={{ marginLeft: "auto" }}></span>
          {state.cached && onRegenerate && (
            <button
              onClick={onRegenerate}
              style={{ fontSize: 11, color: "#64748b", background: "none", border: "1px solid #e2e8f0", borderRadius: 6, padding: "3px 10px", cursor: "pointer", fontFamily: "inherit", marginLeft: 6 }}
              title="Re-generate summary from the document"
            >
              ↻ Re-generate
            </button>
          )}
        </div>
        <div className="td-summary-grid">
          {state.sections.map((sec) => {
            const iconPath = SECTION_ICONS[sec.title];
            const isSynopsis = sec.title === "Synopsis";
            const isDates = sec.title === "Key Dates";
            const isFullWidth = isSynopsis || sec.title === "Scope of Work";

            const renderContent = () => {
              if (isSynopsis) {
                const items = sec.content.split("\n").filter(l => l.includes(":")).map(l => {
                  const parts = l.split(":");
                  return { key: parts[0].trim(), val: parts.slice(1).join(":").trim() };
                });
                return (
                  <div className="it-synopsis-grid">
                    {items.map((it, i) => (
                      <div key={i} className="it-synopsis-item" style={it.key.includes("NAME") ? { gridColumn: "1 / -1" } : {}}>
                        <div className="it-synopsis-key">{it.key}</div>
                        <div className={`it-synopsis-val ${(it.key.includes("VALUE") || it.key.includes("EMD")) ? "highlight" : ""}`}>{it.val}</div>
                      </div>
                    ))}
                  </div>
                );
              }
              if (isDates) {
                const dates = sec.content.split("\n").filter(l => l.trim()).map(l => {
                  let parts = l.includes("—") ? l.split("—") : l.split(":");
                  return { event: parts[0].trim(), date: parts.slice(1).join(" ").trim() };
                });
                return (
                  <div>
                    {dates.map((d, i) => (
                      <div key={i} className="it-date-row">
                        <div className="it-date-event">{d.event}</div>
                        <div className="it-date-val">{d.date}</div>
                      </div>
                    ))}
                  </div>
                );
              }
              if (sec.content.includes("•")) {
                return (
                  <div className="it-bullet-list">
                    {sec.content.split("•").filter(s => s.trim()).map((s, i) => (
                      <div key={i} className="it-bullet-item">
                        <span className="it-bullet-dot">·</span>
                        <span>{s.trim()}</span>
                      </div>
                    ))}
                  </div>
                );
              }
              return <div className="td-summary-section-body">{sec.content}</div>;
            };

            return (
              <div key={sec.title} className="td-summary-section" style={isFullWidth ? { gridColumn: "1 / -1" } : {}}>
                <div className="td-summary-section-title">
                  {iconPath && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={iconPath}/>
                    </svg>
                  )}
                  {sec.title}
                </div>
                {renderContent()}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
};

const TenderDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const [tender, setTender] = useState<Tender | null>(null);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [summaries, setSummaries] = useState<Record<string, SummaryState>>({});
  
  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [isUploadingExt, setIsUploadingExt] = useState(false);
  const fileInputRefExt = useRef<HTMLInputElement>(null);
  
  const handleDeleteDocument = async (docId: string, storagePath?: string) => {
    if (!window.confirm("Are you sure you want to completely remove this document?")) return;
    setIsDeletingId(docId);
    try {
      if (storagePath) {
        await supabase.storage.from("tender-documents").remove([storagePath]);
      } else {
        // Fallback: try parsing the URL if it exists
        const doc = tender?.tender_documents.find(d => d.id === docId);
        if (doc?.public_url) {
           const match = doc.public_url.match(/\/storage\/v1\/object\/public\/tender-documents\/(.+)$/);
           if (match) await supabase.storage.from("tender-documents").remove([match[1]]);
        }
      }
      
      const { error } = await supabase.from("tender_documents").delete().eq("id", docId);
      if (error) throw error;
      
      if (id) fetchTender(id); // Reload to reflect changes
    } catch (err: any) {
      console.error(err);
      alert(`Delete failed: ${err.message}`);
    } finally {
      setIsDeletingId(null);
    }
  };
  
  const handleUploadExtraDoc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !id) return;

    setIsUploadingExt(true);
    try {
      const { v4: uuidv4 } = await import("uuid");
      const ext = file.name.split(".").pop();
      const path = `tenders/${uuidv4()}.${ext}`;

      const { error: upErr } = await supabase.storage.from("tender-documents").upload(path, file);
      if (upErr) throw upErr;

      const { data: urlData } = supabase.storage.from("tender-documents").getPublicUrl(path);
      const publicUrl = urlData?.publicUrl;

      const { error: docErr } = await supabase.from("tender_documents").insert([{
        tender_id: id,
        file_name: file.name,
        public_url: publicUrl,
        storage_path: path,
        file_type: ext,
        file_size: file.size,
      }]);
      if (docErr) throw docErr;

      // Refresh tender docs
      fetchTender(id);
    } catch (err: any) {
      console.error(err);
      alert(`Upload failed: ${err.message}`);
    } finally {
      setIsUploadingExt(false);
      if (fileInputRefExt.current) fileInputRefExt.current.value = "";
    }
  };

  const llmDebug = (() => {
    try {
      return getLLMDebugInfo();
    } catch {
      return null;
    }
  })();

  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [docStructures, setDocStructures] = useState<Record<string, {
    tables: Array<{ caption: string; data: string[][] }>;
    pages: number;
  } | null>>({});
  const [ocrProgress, setOcrProgress] = useState<number>(0);

  const togglePreview = (docId: string) =>
    setPreviewDocId((prev) => (prev === docId ? null : docId));

  const toggleSummary = (docId: string) =>
    setExpandedDocId((prev) => (prev === docId ? null : docId));

  // const runSummarize = async (doc: { id: string; file_name: string; public_url: string }, force = false) => {
  //   const current = summaries[doc.id];

  //   // If already done and not forcing a re-generate → toggle off
  //   if (!force && current?.status === "done") {
  //     setSummaries((prev) => ({ ...prev, [doc.id]: { status: "idle" } }));
  //     return;
  //   }
  //   // Don't restart if already loading
  //   if (current?.status === "loading") return;

  //   setSummaries((prev) => ({ ...prev, [doc.id]: { status: "loading" } }));
  //   try {



  //     const match = doc.public_url.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
  //     if (match) {
  //       const [, bucket, path] = match;
  //       const { data, error } = await supabase.storage.from(bucket).download(decodeURIComponent(path));
  //       if (!error && data) {
  //         const ab = await data.arrayBuffer();
  //         const blob = new Blob([ab], { type: 'application/pdf' });
  //         const file = new File([blob], doc.file_name, { type: 'application/pdf' });
          
  //         // Use Docling for complex document understanding
  //         const result = await extractTextWithDocling(file, (progress) => {
  //           setOcrProgress(progress);
  //         });
          
  //         text = result.text;
  //         structure = { tables: result.tables, pages: result.pages };
  //         setDocStructure(structure);
  //       } else throw error;
  //     }


  //     let text: string;
  //     try {
  //       text = await extractDocumentText(doc.public_url, doc.file_name);
  //     } catch (fetchErr) {
  //       const msg = fetchErr instanceof Error ? fetchErr.message : "";
  //       if (msg.includes("Failed to fetch") && doc.public_url.includes("/storage/v1/object/public/")) {
  //         const match = doc.public_url.match(/\/storage\/v1\/object\/public\/([^/]+)\/(.+)$/);
  //         if (match) {
  //           const [, bucket, path] = match;
  //           const { data, error } = await supabase.storage.from(bucket).download(decodeURIComponent(path));
  //           if (!error && data) {
  //             const ab = await data.arrayBuffer();
  //             text = await extractDocumentTextFromBuffer(ab, doc.file_name);
  //           } else throw fetchErr;
  //         } else throw fetchErr;
  //       } else throw fetchErr;
  //     }
  //     if (!text.trim()) throw new Error("No extractable text found in this document (it may be a scanned image or empty).");
  //     const result = await summarizeDocument(text, doc.file_name);

  //     // Persist to Supabase so it won't be re-generated next time
  //     await supabase
  //       .from("tender_documents")
  //       .update({
  //         ai_summary: { sections: result.sections },
  //         ai_summary_at: new Date().toISOString(),
  //       })
  //       .eq("id", doc.id);

  //     setSummaries((prev) => ({ ...prev, [doc.id]: { status: "done", sections: result.sections, cached: false } }));
  //   } catch (err: unknown) {
  //     const msg =
  //       err instanceof Error && err.message === "GROQ_KEY_MISSING"
  //         ? "LLM not configured. Set VITE_GROQ_API_KEY in .env for Groq, or VITE_USE_OLLAMA=true for local Ollama, then restart the dev server."
  //         : err instanceof Error
  //         ? err.message
  //         : "Failed to summarize document.";
  //     setSummaries((prev) => ({ ...prev, [doc.id]: { status: "error", message: msg } }));
  //   }
  // };


  const runSummarize = async (
    doc: { id: string; file_name: string; public_url: string },
    force = false
  ) => {
    const current = summaries[doc.id];
  
    // Early returns
    if (current?.status === "loading") return;
  
    // Initialize state
    setSummaries((prev) => ({ ...prev, [doc.id]: { status: "loading" } }));
    setOcrProgress(0);
    setDocStructures(prev => ({ ...prev, [doc.id]: null }));

  // ── Variables ─────────────────────────────────────────
  let extractedText: string = "";
  const isPdf = doc.file_name.toLowerCase().endsWith('.pdf');

  try {
    // ── STEP 1: Always download buffer for smart analysis ──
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

    // ── STEP 2: Use Smart Router (Library handles Scanned vs Text detection) ──
    const extraction = await extractDocumentTextFromBuffer(ab, doc.file_name, (progress) => {
      setOcrProgress(progress);
    });

    extractedText = extraction.text;

    // ✅ Update state with structured data if returned (e.g. from Docling)
    if (extraction.tables || extraction.pages) {
      setDocStructures(prev => ({
        ...prev,
        [doc.id]: { 
          tables: extraction.tables || [], 
          pages: extraction.pages || 1 
        }
      }));
    }

    // ═══════════════════════════════════════════════════
    // STEP 3: Validate extracted text
    // ═══════════════════════════════════════════════════
    if (!extractedText.trim()) {
      throw new Error(
        "No extractable text found in this document. " +
        "It may be a scanned image without OCR, password-protected, or empty."
      );
    }

    // ═══════════════════════════════════════════════════
    // STEP 4: Generate AI summary from extracted text
    // ═══════════════════════════════════════════════════
    const summaryResult = await summarizeDocument(extractedText, doc.file_name);

    // ═══════════════════════════════════════════════════
    // STEP 5: Persist to Supabase
    // ═══════════════════════════════════════════════════
    const { error: updateError } = await supabase
      .from("tender_documents")
      .update({
        ai_summary: { 
          sections: summaryResult.sections,
          tables: extraction.tables || [],
          pages: extraction.pages || 1
        },
        ai_summary_at: new Date().toISOString(),
      })
      .eq("id", doc.id);

    if (updateError) {
      console.warn('⚠ Failed to persist summary to Supabase:', updateError);
    }

    // ═══════════════════════════════════════════════════
    // STEP 6: Update UI state & Expand
    // ═══════════════════════════════════════════════════
    setSummaries((prev) => ({
      ...prev,
      [doc.id]: { 
        status: "done", 
        sections: summaryResult.sections, 
        cached: false 
      }
    }));
    setExpandedDocId(doc.id);

  } catch (err: unknown) {
    console.error('❌ Summarization failed for', doc.file_name, err);
    
    let errorMsg = "Failed to summarize document.";
    
    if (err instanceof Error) {
      if (err.message === "GROQ_KEY_MISSING") {
        errorMsg = "LLM not configured. Set VITE_GROQ_API_KEY in .env for Groq, or VITE_USE_OLLAMA=true for local Ollama, then restart the dev server.";
      } else if (err.message?.includes("UNSUPPORTED_TYPE")) {
        errorMsg = `Unsupported file format. Please convert to PDF, DOCX, or XLSX.`;
      } else if (err.message?.includes("No extractable text")) {
        errorMsg = err.message;
      } else {
        errorMsg = err.message;
      }
    }
    
    setSummaries((prev) => ({
      ...prev,
      [doc.id]: { status: "error", message: errorMsg }
    }));
  }
};

  const [eligibility, setEligibility] = useState<
    | { status: "idle" }
    | { status: "loading" }
    | { status: "done"; result: EligibilityResult; cached?: boolean }
    | { status: "error"; message: string }
  >({ status: "idle" });

  // Company docs that have been summarized in the Company Profile page
  const [companyDocs, setCompanyDocs] = useState<{ fileName: string; docType: string; sections: SummarySection[] }[]>([]);

  // Button click handler
  const handleSummarize = (doc: { id: string; file_name: string; public_url: string }) =>
    runSummarize(doc, false);

  const handleCheckEligibility = async (force = false) => {
    if (!company || !company.company_name) return;
    if (!force && eligibility.status === "done") {
      // "Re-check" = hide results (toggle off). User can click "Check Eligibility with AI" to run again.
      setEligibility({ status: "idle" });
      return;
    }
    if (eligibility.status === "loading") return;

    // Collect all summarized docs
    const summarized = Object.entries(summaries)
      .filter(([, v]) => v.status === "done")
      .map(([docId, v]) => {
        const doc = tender?.tender_documents?.find((d: { id: string }) => d.id === docId);
        return {
          fileName: doc?.file_name ?? "Document",
          sections: (v as { status: "done"; sections: SummarySection[] }).sections,
        };
      });

    // Add explicit structured tender criteria so local models don't miss them.
    const explicitCriteriaLines: string[] = [];
    if (tender?.eligibility_criteria?.trim()) {
      explicitCriteriaLines.push(`Eligibility Text: ${tender.eligibility_criteria.trim()}`);
    }
    if (tender?.required_turnover) {
      explicitCriteriaLines.push(`Required Turnover (INR): ${tender.required_turnover}`);
    }
    if (tender?.required_experience_years) {
      explicitCriteriaLines.push(`Required Experience (years): ${tender.required_experience_years}`);
    }
    if (explicitCriteriaLines.length) {
      summarized.push({
        fileName: "Tender Master Record",
        sections: [
          {
            title: "Eligibility & Requirements",
            content: explicitCriteriaLines.join("\n"),
          },
        ],
      });
    }

    if (!summarized.length) {
      setEligibility({ status: "error", message: "Please summarize at least one tender document first, then check eligibility." });
      return;
    }

    setEligibility({ status: "loading" });
    try {
      // Build company doc summaries (already summarized in Company Profile)
      const companyDocSummaries = companyDocs.map((d) => ({
        fileName: `${d.docType}: ${d.fileName}`,
        sections: d.sections,
      }));

      // Build a combined text fallback for deep evidence lookup
      const combinedText = summarized.map((s) => s.sections.map((sec) => sec.content).join("\n\n")).join("\n\n---\n\n");

      const result = await checkTenderEligibility(
        combinedText,
        summarized,
        company as Record<string, unknown>,
        tender?.title,
        companyDocSummaries
      );

      // Local-model safety net: if AI returns unknown/empty despite known criteria, do deterministic checks.
      let finalResult = result;
      if (result.checks.length === 0 && explicitCriteriaLines.length) {
        const checks: EligibilityResult["checks"] = [];
        if (tender?.required_turnover) {
          const yours = Number(company?.avg_annual_turnover ?? 0);
          const required = Number(tender.required_turnover);
          checks.push({
            criterion: "Annual Turnover",
            required: `>= ₹${required.toLocaleString("en-IN")}`,
            yours: yours ? `₹${yours.toLocaleString("en-IN")}` : "Not provided",
            pass: !!yours && yours >= required,
            note: "Deterministic fallback check from tender master fields.",
          });
        }
        if (tender?.required_experience_years) {
          const yours = Number(company?.experience_years ?? 0);
          const required = Number(tender.required_experience_years);
          checks.push({
            criterion: "Experience",
            required: `>= ${required} years`,
            yours: yours ? `${yours} years` : "Not provided",
            pass: !!yours && yours >= required,
            note: "Deterministic fallback check from tender master fields.",
          });
        }
        if (checks.length) {
          finalResult = {
            verdict: verdictFromChecks(checks),
            summary: "Eligibility derived from tender master criteria and company profile fields.",
            checks,
          };
        }
      }

      // Persist to Supabase
      await supabase
        .from("tenders")
        .update({ ai_eligibility: finalResult })
        .eq("id", id);

      setEligibility({ status: "done", result: finalResult });
    } catch (err: unknown) {
      let msg = "Eligibility check failed.";
      if (err instanceof Error) {
        if (err.message === "GROQ_KEY_MISSING") msg = "LLM not configured. Set VITE_GROQ_API_KEY for Groq or VITE_USE_OLLAMA=true for local Ollama in .env.";
        else msg = err.message;
      }
      setEligibility({ status: "error", message: msg });
    }
  };

  useEffect(() => {
    if (id) {
      fetchTender(id);
      fetchCompany();
    }
  }, [id]);

  const fetchCompany = async () => {
    const { data } = await supabase.from("company_profile").select("*").limit(1).single();
    if (data) setCompany(data);

    // Also fetch company documents that have been summarized
    const { data: docs } = await supabase
      .from("company_documents")
      .select("file_name, doc_type, ai_summary")
      .not("ai_summary", "is", null);
    if (docs) {
      setCompanyDocs(
        docs
          .filter((d) => d.ai_summary?.sections?.length)
          .map((d) => ({ fileName: d.file_name, docType: d.doc_type, sections: d.ai_summary.sections }))
      );
    }
  };

  const fetchTender = async (tenderId: string) => {
    const { data, error } = await supabase
      .from("tenders")
      .select(`*, tender_documents(*)`)
      .eq("id", tenderId)
      .single();

    if (error) { console.error(error); }
    else {
      setTender(data);
      // Pre-load any already-cached summaries and structured data from the DB
      if (data?.tender_documents?.length) {
        const initial: Record<string, SummaryState> = {};
        const structures: Record<string, { tables: any[]; pages: number }> = {};
        
        for (const doc of data.tender_documents as Document[]) {
          if (doc.ai_summary?.sections?.length) {
            initial[doc.id] = { status: "done", sections: doc.ai_summary.sections, cached: true };
          }
          if (doc.ai_summary?.tables?.length || doc.ai_summary?.pages) {
            structures[doc.id] = { 
              tables: doc.ai_summary.tables || [], 
              pages: doc.ai_summary.pages || 1 
            };
          }
        }
        if (Object.keys(initial).length) setSummaries(initial);
        if (Object.keys(structures).length) setDocStructures(structures);
      }

      // Pre-load eligibility if exists
      if (data?.ai_eligibility) {
        setEligibility({ status: "done", result: data.ai_eligibility, cached: true });
      }
    }
    setLoading(false);
  };

  if (loading) return (
    <>
      <style>{styles}</style>
      <div className="td-root">
        <div className="td-container td-loading">
          <div className="td-skel" style={{ height: 20, width: 80 }} />
          <div className="td-skel" style={{ height: 160, borderRadius: 12 }} />
          <div className="td-skel" style={{ height: 100, borderRadius: 10 }} />
          <div className="td-skel" style={{ height: 180, borderRadius: 10 }} />
        </div>
      </div>
    </>
  );


  // New component for displaying extracted tables
const TablesPanel = ({ tables }: { tables: Array<{ caption: string; data: string[][] }> }) => {
  if (!tables || tables.length === 0) return null;

  return (
    <div className="td-summary-panel">
      <div className="td-summary-header">
        <div className="td-summary-badge">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>
          </svg>
          Extracted Tables
        </div>
      </div>
      
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {tables.map((table, idx) => (
          <div key={idx} style={{ 
            background: '#fff', 
            border: '1px solid #e2e8f0', 
            borderRadius: 8, 
            overflow: 'hidden' 
          }}>
            {table.caption && (
              <div style={{ 
                padding: '12px 16px', 
                background: '#f8fafc', 
                borderBottom: '1px solid #e2e8f0',
                fontSize: 13,
                fontWeight: 600,
                color: '#334155'
              }}>
                {table.caption}
              </div>
            )}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <tbody>
                  {table.data.map((row, rowIdx) => (
                    <tr key={rowIdx}>
                      {row.map((cell, cellIdx) => (
                        <td 
                          key={cellIdx} 
                          style={{ 
                            padding: '8px 12px', 
                            border: '1px solid #e2e8f0',
                            background: rowIdx === 0 ? '#f8fafc' : '#fff',
                            fontWeight: rowIdx === 0 ? 600 : 400,
                            color: '#475569'
                          }}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// ── NEW: Tender-level Audit Report Component ──────────────────────────
const TenderAuditReport = ({ summary }: { summary: any }) => {
  if (!summary || !summary.sections?.length) return null;

  const renderContent = (secTitle: string, content: string) => {
    // Shared parsing logic similar to ImportTender
    if (secTitle === "Synopsis") {
      const items = content.split("\n").filter(l => l.includes(":")).map(l => {
        const parts = l.split(":");
        return { key: parts[0].trim(), val: parts.slice(1).join(":").trim() };
      });
      return (
        <div className="it-synopsis-grid">
          {items.map((it, i) => (
            <div key={i} className="it-synopsis-item">
              <div className="it-synopsis-key">{it.key}</div>
              <div className="it-synopsis-val">{it.val}</div>
            </div>
          ))}
        </div>
      );
    }
    if (secTitle === "Key Dates") {
      const dates = content.split("\n").filter(l => l.trim().length > 0).map(l => {
        let parts = l.includes("—") ? l.split("—") : l.split(":");
        return { event: parts[0].trim(), date: parts.slice(1).join(" ").trim() };
      });
      return (
        <div>
          {dates.map((d, i) => (
            <div key={i} className="it-date-row">
              <div className="it-date-event">{d.event}</div>
              <div className="it-date-val">{d.date}</div>
            </div>
          ))}
        </div>
      );
    }
    return <div className="td-prose">{content}</div>;
  };

  return (
    <div className="td-card" style={{ borderLeft: "4px solid #7c3aed" }}>
      <div className="td-card-header">
        <div className="td-card-icon" style={{ background: "#7c3aed" }}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
          </svg>
        </div>
        <span className="td-card-title" style={{ color: "#7c3aed" }}>Comprehensive Audit Report</span>
        <span style={{ marginLeft: "auto", fontSize: 10, fontWeight: 700, background: "rgba(124,58,237,0.1)", color: "#7c3aed", padding: "2px 8px", borderRadius: 4 }}>AI GENERATED</span>
      </div>
      <div className="td-card-body" style={{ background: "#fdfaff" }}>
        <div className="td-summary-grid">
          {summary.sections.map((sec: any, idx: number) => (
            <div key={idx} className="td-summary-section" style={{ gridColumn: ["Synopsis", "Scope of Work"].includes(sec.title) ? "1 / -1" : "auto" }}>
              <div className="td-summary-section-title">{sec.title}</div>
              <div className="td-summary-section-body">
                {renderContent(sec.title, sec.content)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

  if (!tender) return (
    <>
      <style>{styles}</style>
      <div className="td-root" style={{ textAlign: "center", paddingTop: 100, color: "#94a3b8" }}>
        Tender not found.
      </div>
    </>
  );

  const overdue = isOverdue(tender.bid_end_date);

  return (
    <>
      <style>{styles}</style>
      <div className="td-root">
        <div className="td-container">

          {/* Back */}
          <button className="td-back" onClick={() => navigate(-1)}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
            Back to Tenders
          </button>

          {/* Hero */}
          <div className="td-hero">
            <div className="td-hero-top">
              <div>
                <div className="td-ref">{tender.reference_no || "No reference"}</div>
                <h1 className="td-title">{tender.title}</h1>
                <div className="td-meta">
                  <span className="td-meta-item">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
                    {tender.authority_name || "—"}
                  </span>
                  {(tender.state || tender.district) && (
                    <span className="td-meta-item">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                      {[tender.district, tender.state].filter(Boolean).join(", ")}
                    </span>
                  )}
                </div>
              </div>
              {tender.status && (
                <span className={statusClass(tender.status)}>{tender.status}</span>
              )}
            </div>
          </div>

          {/* KPI strip */}
          <div className="td-kpis">
            <div className="td-kpi">
              <div className="td-kpi-label">Estimated Value</div>
              <div className="td-kpi-value-sm">{fmt(tender.estimated_value)}</div>
            </div>
            <div className="td-kpi">
              <div className="td-kpi-label">EMD Amount</div>
              <div className="td-kpi-value-sm">{fmt(tender.emd_amount)}</div>
            </div>
            {tender.tender_fee != null && (
              <div className="td-kpi">
                <div className="td-kpi-label">Tender Fee</div>
                <div className="td-kpi-value-sm">{fmt(tender.tender_fee)}</div>
              </div>
            )}
            <div className={`td-kpi ${overdue ? "td-kpi-danger" : ""}`}>
              <div className="td-kpi-label">Bid End Date</div>
              <div className="td-kpi-value-sm" style={overdue ? { color: "#dc2626" } : {}}>
                {fmtDate(tender.bid_end_date)}
              </div>
              {overdue && <div className="td-kpi-sub" style={{ color: "#dc2626" }}>Deadline passed</div>}
            </div>
          </div>

          {/* ── NEW: Comprehensive Audit Report (if imported via AI Agent) ── */}
          <TenderAuditReport summary={tender.ai_summary} />

          {/* Authority Info */}
          <div className="td-card">
            <div className="td-card-header">
              <div className="td-card-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                </svg>
              </div>
              <span className="td-card-title">Authority Details</span>
            </div>
            <div className="td-card-body">
              <div className="td-info-grid">
                <div className="td-info-item">
                  <div className="td-info-label">Authority Name</div>
                  <div className="td-info-value">{tender.authority_name || "—"}</div>
                </div>
                <div className="td-info-item">
                  <div className="td-info-label">Authority Type</div>
                  <div className="td-info-value">{tender.authority_type || "—"}</div>
                </div>
                <div className="td-info-item">
                  <div className="td-info-label">State</div>
                  <div className="td-info-value">{tender.state || "—"}</div>
                </div>
                <div className="td-info-item">
                  <div className="td-info-label">District</div>
                  <div className="td-info-value">{tender.district || "—"}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Description */}
          {tender.description && (
            <div className="td-card">
              <div className="td-card-header">
                <div className="td-card-icon">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <line x1="17" y1="10" x2="3" y2="10"/><line x1="21" y1="6" x2="3" y2="6"/><line x1="21" y1="14" x2="3" y2="14"/><line x1="17" y1="18" x2="3" y2="18"/>
                  </svg>
                </div>
                <span className="td-card-title">Description</span>
              </div>
              <div className="td-card-body">
                <p className="td-prose">{tender.description}</p>
              </div>
            </div>
          )}

          {/* Eligibility */}
          {(tender.eligibility_criteria || tender.required_turnover || tender.required_experience_years) && (
            <div className="td-card">
              <div className="td-card-header">
                <div className="td-card-icon">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/>
                  </svg>
                </div>
                <span className="td-card-title">Eligibility Criteria</span>
              </div>
              <div className="td-card-body">
                {tender.eligibility_criteria && (
                  <p className="td-prose" style={{ marginBottom: (tender.required_turnover || tender.required_experience_years) ? 20 : 0 }}>
                    {tender.eligibility_criteria}
                  </p>
                )}
                {(tender.required_turnover || tender.required_experience_years) && (
                  <div className="td-info-grid">
                    {tender.required_turnover && (
                      <div className="td-info-item">
                        <div className="td-info-label">Required Turnover</div>
                        <div className="td-info-value">{fmt(tender.required_turnover)}</div>
                      </div>
                    )}
                    {tender.required_experience_years && (
                      <div className="td-info-item">
                        <div className="td-info-label">Required Experience</div>
                        <div className="td-info-value">{tender.required_experience_years} year{tender.required_experience_years !== 1 ? "s" : ""}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── AI Eligibility Check ───────────────────── */}
          <div className="td-card">
            <div className="td-card-header">
              <div className="td-card-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                </svg>
              </div>
              <span className="td-card-title">Eligibility Check</span>
              {company?.company_name && (
                <span style={{ fontSize: 11, color: "#94a3b8", marginLeft: "auto" }}>
                  vs. <strong style={{ color: "#374151" }}>{company.company_name}</strong>
                </span>
              )}
              <a href="/company" style={{ fontSize: 11, color: "#0284c7", marginLeft: 10, textDecoration: "none", fontWeight: 600 }}>Edit Profile →</a>
            </div>
            <div className="td-card-body">
              {/* No company profile set up */}
              {(!company || !company.company_name) ? (
                <div style={{ background: "rgba(2,132,199,0.05)", border: "1px solid rgba(2,132,199,0.2)", borderRadius: 10, padding: "16px 20px", fontSize: 13, color: "#0369a1", display: "flex", alignItems: "center", gap: 12 }}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
                  </svg>
                  <span>Set up your <a href="/company" style={{ color: "#0284c7", fontWeight: 600, textDecoration: "underline" }}>Company Profile</a> to check your eligibility for this tender automatically.</span>
                </div>
              ) : (
                <>
                  {/* Action row */}
                  <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: eligibility.status !== "idle" ? 16 : 0 }}>
                    <button
                      onClick={() => handleCheckEligibility(eligibility.status === "done")}
                      disabled={eligibility.status === "loading"}
                      style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 9, border: "none", background: eligibility.status === "done" ? "#0f172a" : "linear-gradient(135deg,#7c3aed,#0284c7)", color: "#fff", fontSize: 13, fontWeight: 700, fontFamily: "inherit", cursor: eligibility.status === "loading" ? "wait" : "pointer", opacity: eligibility.status === "loading" ? 0.7 : 1, transition: "opacity 0.15s" }}
                    >
                      {eligibility.status === "loading" ? (
                        <><span style={{ width: 13, height: 13, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block", animation: "td-spin 0.6s linear infinite" }} /> Analyzing with AI…</>
                      ) : eligibility.status === "done" ? "↻ Re-check Eligibility" : "✦ Check Eligibility with AI"}
                    </button>
                    <span style={{ fontSize: 11, color: "#94a3b8", fontStyle: "italic" }}>
                      {eligibility.status === "idle" ? "Reads from summarized tender documents" : eligibility.status === "loading" ? (isOllamaEnabled() ? "Sending to Ollama…" : "Sending to Groq AI…") : ""}
                    </span>
                    {eligibility.status === "done" && (
                      <button onClick={() => setEligibility({ status: "idle" })} style={{ marginLeft: "auto", fontSize: 11, color: "#94a3b8", background: "none", border: "1px solid #e2e8f0", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontFamily: "inherit" }}>Hide</button>
                    )}
                  </div>
                  {llmDebug && (
                    <div style={{ fontSize: 11, color: "#64748b", marginBottom: 12 }}>
                      LLM runtime: {llmDebug.provider} / {llmDebug.model}
                      {llmDebug.baseUrl ? ` @ ${llmDebug.baseUrl}` : ""}
                      {llmDebug.browserHost ? ` | browser: ${llmDebug.browserHost}` : ""}
                    </div>
                  )}

                  {/* Error */}
                  {eligibility.status === "error" && (
                    <div style={{ display: "flex", gap: 10, padding: "12px 16px", background: "#fef2f2", borderRadius: 8, color: "#dc2626", fontSize: 13, alignItems: "flex-start" }}>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, marginTop: 1 }}>
                        <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                      </svg>
                      {eligibility.message}
                    </div>
                  )}

                  {/* Results */}
                  {eligibility.status === "done" && (() => {
                    const r = eligibility.result;
                    const verdictConfig = {
                      eligible:       { label: "✅ Eligible",            bg: "rgba(22,163,74,0.08)",   border: "rgba(22,163,74,0.25)",   color: "#15803d" },
                      partial:        { label: "⚠️ Partially Eligible",  bg: "rgba(234,179,8,0.08)",   border: "rgba(234,179,8,0.3)",    color: "#a16207" },
                      "not-eligible": { label: "❌ Not Eligible",        bg: "rgba(220,38,38,0.07)",   border: "rgba(220,38,38,0.2)",    color: "#b91c1c" },
                      unknown:        { label: "— Unknown",              bg: "rgba(100,116,139,0.07)", border: "#e2e8f0",                 color: "#64748b" },
                    }[r.verdict];
                    const passedCount = r.checks.filter((c) => c.pass).length;

                    return (
                      <>
                        {/* Verdict banner */}
                        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "14px 18px", borderRadius: 10, background: verdictConfig.bg, border: `1px solid ${verdictConfig.border}`, marginBottom: 12 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                              <span style={{ fontSize: 15, fontWeight: 700, color: verdictConfig.color }}>{verdictConfig.label}</span>
                              <span style={{ fontSize: 11, color: verdictConfig.color, opacity: 0.75 }}>{passedCount}/{r.checks.length} criteria met</span>
                            </div>
                            <p style={{ fontSize: 12, color: "#374151", lineHeight: 1.6, margin: 0 }}>{r.summary}</p>
                          </div>
                        </div>

                        {/* Criteria rows */}
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {r.checks.map((c) => (
                            <div key={c.criterion} style={{ display: "grid", gridTemplateColumns: "24px 1fr auto", alignItems: "start", gap: 10, padding: "10px 14px", borderRadius: 8, border: "1px solid #f1f5f9", background: c.pass ? "rgba(22,163,74,0.03)" : "rgba(220,38,38,0.03)" }}>
                              <span style={{ fontSize: 16, color: c.pass ? "#16a34a" : "#dc2626", paddingTop: 1 }}>{c.pass ? "✓" : "✗"}</span>
                              <div>
                                <div style={{ fontSize: 13, fontWeight: 600, color: "#0f172a", marginBottom: 2 }}>{c.criterion}</div>
                                {c.note && <div style={{ fontSize: 11, color: "#64748b", lineHeight: 1.5 }}>{c.note}</div>}
                              </div>
                              <div style={{ textAlign: "right", fontSize: 11, flexShrink: 0 }}>
                                <div style={{ color: c.pass ? "#16a34a" : "#dc2626", fontWeight: 600, marginBottom: 2 }}>Yours: {c.yours}</div>
                                <div style={{ color: "#94a3b8" }}>Required: {c.required}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </>
                    );
                  })()}
                </>
              )}
            </div>
          </div>

          {/* Documents */}
          <div className="td-card">
            <div className="td-card-header">
              <div className="td-card-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                </svg>
              </div>
              <span className="td-card-title">Documents</span>
              {tender.tender_documents?.length > 0 && (
                <span style={{ marginLeft: 12, fontSize: 12, color: "#94a3b8" }}>
                  {tender.tender_documents.length} file{tender.tender_documents.length !== 1 ? "s" : ""}
                </span>
              )}
              <div style={{ marginLeft: "auto" }}>
                <input 
                  type="file" 
                  ref={fileInputRefExt} 
                  style={{ display: 'none' }} 
                  onChange={handleUploadExtraDoc} 
                />
                <button 
                  className="td-doc-btn" 
                  onClick={() => fileInputRefExt.current?.click()}
                  disabled={isUploadingExt}
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{marginRight: 4}}><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  {isUploadingExt ? "Uploading..." : "Add Document"}
                </button>
              </div>
            </div>
            <div className="td-card-body">
              {tender.tender_documents?.length > 0 ? (
                <div className="td-doc-list">
                  {tender.tender_documents.map((doc) => {
                    const ext = getFileExt(doc.file_name);
                    const isPreviewing = previewDocId === doc.id;
                    const summaryState = summaries[doc.id] ?? { status: "idle" };
                    const isSummarized = summaryState.status === "done";
                    const isSummaryLoading = summaryState.status === "loading";
                    const isExpanded = expandedDocId === doc.id;

                    return (
                      <div key={doc.id} className="td-doc-entry">
                        <div className="td-doc-item">
                          <div className="td-doc-icon">
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                            </svg>
                          </div>
                          <span className="td-doc-name">{doc.file_name}</span>
                          {ext && <span className="td-doc-ext">{ext}</span>}
                          
                          <div className="td-doc-actions">
                            <button
                              className="td-doc-btn"
                              style={{ color: "#dc2626", borderColor: "rgba(220, 38, 38, 0.2)" }}
                              onClick={() => handleDeleteDocument(doc.id, doc.storage_path)}
                              title="Delete Document"
                              disabled={isDeletingId === doc.id}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{marginRight: 4}}>
                                <polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                              </svg>
                              {isDeletingId === doc.id ? "Deleting..." : "Delete"}
                            </button>

                            <a
                              href={doc.public_url}
                              download={doc.file_name}
                              target="_blank"
                              rel="noreferrer"
                              className="td-doc-btn"
                              title="Download"
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                              </svg>
                              Download
                            </a>

                            <button
                              className={`td-doc-btn td-doc-btn-preview${isPreviewing ? " active" : ""}`}
                              onClick={() => togglePreview(doc.id)}
                            >
                              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                              </svg>
                              {isPreviewing ? "Hide Preview" : "Show Preview"}
                            </button>

                            {/* Summary Toggle Logic */}
                            {!isSummarized ? (
                              <button
                                className="td-doc-btn td-doc-btn-summarize"
                                onClick={() => runSummarize(doc)}
                                disabled={isSummaryLoading}
                              >
                                {isSummaryLoading ? (
                                  <><div className="td-summary-spinner" style={{ width: 11, height: 11, borderWidth: 1.5, marginRight: 6 }} /> Analyzing…</>
                                ) : (
                                  <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{marginRight: 6}}><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg> Summarize</>
                                )}
                              </button>
                            ) : (
                              <div style={{ display: 'flex', gap: 6 }}>
                                <button
                                  className={`td-doc-btn${isExpanded ? " active" : ""}`}
                                  onClick={() => toggleSummary(doc.id)}
                                  style={isExpanded ? { background: '#0f172a', color: '#fff' } : {}}
                                >
                                  {isExpanded ? (
                                    <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{marginRight: 6}}><polyline points="18 15 12 9 6 15"/></svg> Hide Summary</>
                                  ) : (
                                    <><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{marginRight: 6}}><polyline points="6 9 12 15 18 9"/></svg> Show Summary</>
                                  )}
                                </button>
                                <button
                                  className="td-doc-btn"
                                  onClick={() => runSummarize(doc, true)}
                                  title="Regenerate Summary"
                                  disabled={isSummaryLoading}
                                  style={{ padding: '0 8px' }}
                                >
                                  {isSummaryLoading ? "..." : "↻"}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Collapsible Content Area */}
                        {isSummaryLoading && ocrProgress > 0 && ocrProgress < 100 && (
                          <div style={{ height: 3, background: "#e2e8f0", borderRadius: 3, margin: "0 10px 10px", overflow: "hidden" }}>
                            <div style={{ height: "100%", width: `${ocrProgress}%`, background: "#0284c7", transition: "width 0.3s ease" }} />
                          </div>
                        )}

                        {isExpanded && isSummarized && (
                          <div style={{ padding: "0 20px 20px", borderTop: "1px solid #f1f5f9", marginTop: 10, paddingTop: 15 }}>
                            <SummaryPanel state={summaryState} onRegenerate={() => runSummarize(doc, true)} />
                            {docStructures[doc.id] && (
                              <div style={{ marginTop: 24 }}>
                                <TablesPanel tables={docStructures[doc.id]!.tables} />
                              </div>
                            )}
                          </div>
                        )}

                        {summaryState.status === "error" && (
                          <div className="td-summary-error" style={{ margin: "0 20px 20px" }}>
                            {summaryState.message}
                            <button onClick={() => runSummarize(doc, true)} style={{ marginLeft: 8, textDecoration: "underline", background: "none", border: "none", color: "inherit", cursor: "pointer", fontSize: "inherit" }}>Try Again</button>
                          </div>
                        )}

                        {/* HIGH-QUALITY PREVIEW RESTORED */}
                        {isPreviewing && (
                          <div className="td-doc-preview-panel">
                             <InlinePreview doc={doc} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="td-no-docs">No documents attached to this tender.</div>
              )}
            </div>
          </div>

        </div>
      </div>
    </>
  );
};

export default TenderDetails;
import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { extractDocumentText, summarizeDocument, checkTenderEligibility, type SummarySection, type EligibilityResult } from "../lib/groqSummarize";

interface Document {
  id: string;
  file_name: string;
  public_url: string;
  file_type?: string;
  file_size?: number;
  ai_summary?: { sections: SummarySection[] } | null;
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

const styles = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .td-root {
    font-family: 'DM Sans', sans-serif;
    min-height: 100vh;
    background: #f5f7fa;
    color: #1e293b;
    padding: 40px 24px 80px;
  }

  .td-container {
    max-width: 900px;
    margin: 0 auto;
  }

  /* Back button */
  .td-back {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 13px;
    font-weight: 500;
    color: #64748b;
    background: none;
    border: none;
    cursor: pointer;
    padding: 0;
    margin-bottom: 28px;
    transition: color 0.15s;
    font-family: 'DM Sans', sans-serif;
  }
  .td-back:hover { color: #0284c7; }

  /* Hero card */
  .td-hero {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    padding: 32px 36px;
    margin-bottom: 24px;
    box-shadow: 0 1px 4px rgba(0,0,0,0.04);
  }

  .td-hero-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 20px;
    flex-wrap: wrap;
  }

  .td-ref {
    font-family: 'DM Mono', 'Courier New', monospace;
    font-size: 12px;
    color: #64748b;
    background: #f1f5f9;
    border-radius: 4px;
    padding: 4px 9px;
    display: inline-block;
    margin-bottom: 10px;
  }

  .td-title {
    font-family: 'DM Serif Display', serif;
    font-size: 30px;
    color: #0f172a;
    line-height: 1.2;
    margin-bottom: 10px;
  }

  .td-meta {
    display: flex;
    align-items: center;
    gap: 16px;
    flex-wrap: wrap;
  }

  .td-meta-item {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: 13px;
    color: #64748b;
  }

  .td-meta-item svg { flex-shrink: 0; }

  .td-status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    padding: 5px 11px;
    border-radius: 999px;
    white-space: nowrap;
  }

  .td-status::before {
    content: '';
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
  }

  .td-status-active    { background: #dcfce7; color: #16a34a; }
  .td-status-closed    { background: #fee2e2; color: #dc2626; }
  .td-status-draft     { background: #f1f5f9; color: #64748b; }
  .td-status-pending   { background: #fef9c3; color: #ca8a04; }
  .td-status-cancelled { background: #fde8d8; color: #ea580c; }
  .td-status-default   { background: #f1f5f9; color: #64748b; }

  /* KPI strip */
  .td-kpis {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
    gap: 1px;
    background: #e2e8f0;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
    margin-bottom: 24px;
  }

  .td-kpi {
    background: #ffffff;
    padding: 20px 22px;
  }

  .td-kpi-label {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.09em;
    text-transform: uppercase;
    color: #94a3b8;
    margin-bottom: 6px;
  }

  .td-kpi-value {
    font-size: 20px;
    font-weight: 600;
    color: #0f172a;
    line-height: 1.1;
  }

  .td-kpi-value-sm {
    font-size: 15px;
    font-weight: 600;
    color: #0f172a;
  }

  .td-kpi-sub {
    font-size: 11px;
    color: #94a3b8;
    margin-top: 2px;
  }

  .td-kpi-danger .td-kpi-value { color: #dc2626; }
  .td-kpi-warn .td-kpi-value   { color: #d97706; }

  /* Section cards */
  .td-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
    margin-bottom: 20px;
    box-shadow: 0 1px 4px rgba(0,0,0,0.03);
  }

  .td-card-header {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 16px 24px;
    border-bottom: 1px solid #f1f5f9;
    background: #f8fafc;
  }

  .td-card-icon {
    width: 30px;
    height: 30px;
    border-radius: 7px;
    background: rgba(2,132,199,0.08);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .td-card-title {
    font-size: 13px;
    font-weight: 600;
    color: #374151;
    letter-spacing: 0.01em;
  }

  .td-card-body {
    padding: 22px 24px;
  }

  .td-prose {
    font-size: 14px;
    color: #475569;
    line-height: 1.75;
    white-space: pre-wrap;
  }

  /* Info grid */
  .td-info-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 16px 32px;
  }

  .td-info-item {}

  .td-info-label {
    font-size: 11px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: #94a3b8;
    margin-bottom: 4px;
  }

  .td-info-value {
    font-size: 14px;
    font-weight: 500;
    color: #0f172a;
  }

  /* Documents */
  .td-doc-list {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .td-doc-entry {
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
    background: #ffffff;
    transition: border-color 0.15s, box-shadow 0.15s;
  }

  .td-doc-entry:has(.td-doc-preview-panel) {
    border-color: #bae6fd;
    box-shadow: 0 2px 12px rgba(2,132,199,0.08);
  }

  .td-doc-item {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 13px 16px;
    background: #f8fafc;
  }

  .td-doc-icon {
    width: 36px;
    height: 36px;
    border-radius: 8px;
    background: rgba(2,132,199,0.08);
    display: flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  .td-doc-name {
    flex: 1;
    font-size: 13px;
    font-weight: 500;
    color: #0f172a;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .td-doc-ext {
    font-family: 'DM Mono', monospace;
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    padding: 2px 6px;
    border-radius: 4px;
    background: rgba(2,132,199,0.08);
    color: #0284c7;
    flex-shrink: 0;
    margin-right: 4px;
  }

  .td-doc-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .td-doc-btn {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 12px;
    font-weight: 600;
    font-family: 'DM Sans', sans-serif;
    padding: 6px 12px;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
    background: #ffffff;
    color: #64748b;
    cursor: pointer;
    text-decoration: none;
    transition: all 0.12s;
    white-space: nowrap;
  }

  .td-doc-btn:hover {
    background: #f0f9ff;
    border-color: #bae6fd;
    color: #0284c7;
  }

  .td-doc-btn-preview {
    background: rgba(2,132,199,0.06);
    border-color: rgba(2,132,199,0.2);
    color: #0284c7;
  }

  .td-doc-btn-preview:hover {
    background: rgba(2,132,199,0.14);
    border-color: #0284c7;
  }

  .td-doc-btn-preview.active {
    background: #0284c7;
    border-color: #0284c7;
    color: #ffffff;
  }

  .td-doc-btn-preview.active:hover {
    background: #0369a1;
  }

  /* Inline preview panel */
  .td-doc-preview-panel {
    border-top: 1px solid #e2e8f0;
    background: #0f172a;
    animation: previewSlide 0.2s ease;
  }

  @keyframes previewSlide {
    from { opacity: 0; transform: translateY(-6px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .td-doc-preview-iframe {
    width: 100%;
    height: 600px;
    border: none;
    display: block;
  }

  .td-doc-preview-img {
    display: block;
    max-width: 100%;
    max-height: 600px;
    margin: 0 auto;
    object-fit: contain;
    padding: 16px;
  }

  .td-doc-preview-unsupported {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 48px 24px;
    color: #94a3b8;
    text-align: center;
  }

  .td-doc-preview-unsupported svg { opacity: 0.4; }

  .td-doc-preview-unsupported p {
    font-size: 13px;
    color: #64748b;
    margin: 0;
  }

  .td-no-docs {
    text-align: center;
    padding: 32px;
    color: #94a3b8;
    font-size: 14px;
  }

  /* ── AI Summary Panel ─────────────────────────────────── */
  .td-summary-panel {
    border-top: 1px solid #e2e8f0;
    background: linear-gradient(135deg, #f8fafc 0%, #f0f7ff 100%);
    animation: previewSlide 0.22s ease;
    padding: 22px 24px 24px;
  }

  .td-summary-header {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 16px;
  }

  .td-summary-badge {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    background: rgba(2,132,199,0.1);
    border: 1px solid rgba(2,132,199,0.2);
    color: #0284c7;
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    padding: 3px 9px;
    border-radius: 999px;
  }

  .td-summary-title {
    font-size: 13px;
    font-weight: 600;
    color: #0f172a;
    flex: 1;
  }

  .td-summary-model {
    font-size: 10px;
    color: #94a3b8;
    font-style: italic;
  }

  .td-summary-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 12px;
  }

  @media (max-width: 700px) {
    .td-summary-grid { grid-template-columns: 1fr; }
  }

  .td-summary-section {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 14px 16px;
    position: relative;
  }

  .td-summary-section-title {
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.1em;
    color: #0284c7;
    margin-bottom: 14px;
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .it-synopsis-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 12px; }
  .it-synopsis-item { display: flex; flex-direction: column; gap: 4px; padding: 10px; background: #f8fafc; border-radius: 8px; border: 1px solid #f1f5f9; }
  .it-synopsis-key { font-size: 9px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; }
  .it-synopsis-val { font-size: 13px; font-weight: 600; color: #1e293b; line-height: 1.4; }
  .it-synopsis-val.highlight { color: #0284c7; font-size: 15px; font-weight: 800; }

  .it-date-row { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; padding: 8px 12px; background: #f0f9ff; border-radius: 6px; border: 1px solid #e0f2fe; }
  .it-date-event { flex: 1; font-size: 12.5px; font-weight: 600; color: #0369a1; }
  .it-date-val { font-size: 12.5px; font-weight: 700; color: #0284c7; background: #fff; padding: 1px 6px; border-radius: 4px; border: 1px solid #e0f2fe; }

  .it-bullet-list { list-style: none; display: flex; flex-direction: column; gap: 8px; }
  .it-bullet-item { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; line-height: 1.6; color: #374151; }
  .it-bullet-dot { color: #0284c7; font-weight: 900; }

  .td-summary-section-body {
    font-size: 13.5px;
    color: #374151;
    line-height: 1.7;
    white-space: pre-wrap;
  }

  .td-summary-loading {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 12px 0;
    color: #64748b;
    font-size: 13px;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  .td-summary-spinner {
    width: 16px; height: 16px;
    border: 2px solid #e2e8f0;
    border-top-color: #0284c7;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
    flex-shrink: 0;
  }

  .td-summary-error {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 12px 16px;
    background: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 8px;
    color: #dc2626;
    font-size: 13px;
    line-height: 1.5;
  }

  .td-summary-error svg { flex-shrink: 0; margin-top: 1px; }

  .td-doc-btn-summarize {
    background: rgba(109,40,217,0.06);
    border-color: rgba(109,40,217,0.2);
    color: #7c3aed;
  }

  .td-doc-btn-summarize:hover {
    background: rgba(109,40,217,0.14);
    border-color: #7c3aed;
    color: #7c3aed;
  }

  .td-doc-btn-summarize.active {
    background: #7c3aed;
    border-color: #7c3aed;
    color: #ffffff;
  }

  .td-doc-btn-summarize.active:hover { background: #6d28d9; }

  .td-doc-btn-summarize.loading {
    background: rgba(109,40,217,0.08);
    border-color: rgba(109,40,217,0.2);
    color: #7c3aed;
    cursor: wait;
    pointer-events: none;
  }

  /* Loading / skeleton */
  .td-loading {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .td-skel {
    background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
    background-size: 200% 100%;
    border-radius: 8px;
    animation: shimmer 1.4s infinite;
  }

  @keyframes shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }

  @media (max-width: 600px) {
    .td-hero { padding: 24px 20px; }
    .td-title { font-size: 22px; }
    .td-info-grid { grid-template-columns: 1fr; }
    .td-card-body { padding: 18px 16px; }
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

  const togglePreview = (docId: string) =>
    setPreviewDocId((prev) => (prev === docId ? null : docId));

  const runSummarize = async (doc: { id: string; file_name: string; public_url: string }, force = false) => {
    const current = summaries[doc.id];

    // If already done and not forcing a re-generate → toggle off
    if (!force && current?.status === "done") {
      setSummaries((prev) => ({ ...prev, [doc.id]: { status: "idle" } }));
      return;
    }
    // Don't restart if already loading
    if (current?.status === "loading") return;

    setSummaries((prev) => ({ ...prev, [doc.id]: { status: "loading" } }));
    try {
      const text = await extractDocumentText(doc.public_url, doc.file_name);
      if (!text.trim()) throw new Error("No extractable text found in this document (it may be a scanned image or empty).");
      const result = await summarizeDocument(text, doc.file_name);

      // Persist to Supabase so it won't be re-generated next time
      await supabase
        .from("tender_documents")
        .update({
          ai_summary: { sections: result.sections },
          ai_summary_at: new Date().toISOString(),
        })
        .eq("id", doc.id);

      setSummaries((prev) => ({ ...prev, [doc.id]: { status: "done", sections: result.sections, cached: false } }));
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.message === "GROQ_KEY_MISSING"
          ? "Groq API key not configured. Please set VITE_GROQ_API_KEY in your .env file and restart the dev server."
          : err instanceof Error
          ? err.message
          : "Failed to summarize document.";
      setSummaries((prev) => ({ ...prev, [doc.id]: { status: "error", message: msg } }));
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

      const result = await checkTenderEligibility(
        summarized,
        company as Record<string, unknown>,
        tender?.title,
        companyDocSummaries
      );

      // Persist to Supabase
      await supabase
        .from("tenders")
        .update({ ai_eligibility: result })
        .eq("id", id);

      setEligibility({ status: "done", result });
    } catch (err: unknown) {
      let msg = "Eligibility check failed.";
      if (err instanceof Error) {
        if (err.message === "GROQ_KEY_MISSING") msg = "Groq API key not configured. Set VITE_GROQ_API_KEY in your .env file.";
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
      // Pre-load any already-cached summaries from the DB
      if (data?.tender_documents?.length) {
        const initial: Record<string, SummaryState> = {};
        for (const doc of data.tender_documents as Document[]) {
          if (doc.ai_summary?.sections?.length) {
            initial[doc.id] = { status: "done", sections: doc.ai_summary.sections, cached: true };
          }
        }
        if (Object.keys(initial).length) setSummaries(initial);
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
                      onClick={() => handleCheckEligibility()}
                      disabled={eligibility.status === "loading"}
                      style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 9, border: "none", background: eligibility.status === "done" ? "#0f172a" : "linear-gradient(135deg,#7c3aed,#0284c7)", color: "#fff", fontSize: 13, fontWeight: 700, fontFamily: "inherit", cursor: eligibility.status === "loading" ? "wait" : "pointer", opacity: eligibility.status === "loading" ? 0.7 : 1, transition: "opacity 0.15s" }}
                    >
                      {eligibility.status === "loading" ? (
                        <><span style={{ width: 13, height: 13, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block", animation: "td-spin 0.6s linear infinite" }} /> Analyzing with AI…</>
                      ) : eligibility.status === "done" ? "↻ Re-check Eligibility" : "✦ Check Eligibility with AI"}
                    </button>
                    <span style={{ fontSize: 11, color: "#94a3b8", fontStyle: "italic" }}>
                      {eligibility.status === "idle" ? "Reads from summarized tender documents" : eligibility.status === "loading" ? "Sending to Groq AI…" : ""}
                    </span>
                    {eligibility.status === "done" && (
                      <button onClick={() => setEligibility({ status: "idle" })} style={{ marginLeft: "auto", fontSize: 11, color: "#94a3b8", background: "none", border: "1px solid #e2e8f0", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontFamily: "inherit" }}>Hide</button>
                    )}
                  </div>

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
                <span style={{ marginLeft: "auto", fontSize: 12, color: "#94a3b8" }}>
                  {tender.tender_documents.length} file{tender.tender_documents.length !== 1 ? "s" : ""}
                </span>
              )}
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
                    const showSummaryPanel = summaryState.status === "loading" || summaryState.status === "done" || summaryState.status === "error";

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
                            {/* Download */}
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

                            {/* Show / Hide Preview */}
                            <button
                              className={`td-doc-btn td-doc-btn-preview${isPreviewing ? " active" : ""}`}
                              onClick={() => togglePreview(doc.id)}
                            >
                              {isPreviewing ? (
                                <>
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/>
                                  </svg>
                                  Hide Preview
                                </>
                              ) : (
                                <>
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>
                                  </svg>
                                  Show Preview
                                </>
                              )}
                            </button>

                            {/* Summarize */}
                            <button
                              className={`td-doc-btn td-doc-btn-summarize${
                                isSummarized ? " active" : isSummaryLoading ? " loading" : ""
                              }`}
                              onClick={() => handleSummarize(doc)}
                              title={isSummarized ? "Hide Summary" : "Summarize with AI"}
                            >
                              {isSummaryLoading ? (
                                <>
                                  <div className="td-summary-spinner" style={{ width: 11, height: 11, borderWidth: 1.5 }} />
                                  Summarizing…
                                </>
                              ) : isSummarized ? (
                                <>
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M12 2a10 10 0 1 0 10 10H12V2z"/><path d="M12 2a10 10 0 0 1 10 10"/>
                                  </svg>
                                  Hide Summary
                                </>
                              ) : (
                                <>
                                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M12 2a10 10 0 1 0 10 10H12V2z"/><path d="M12 2a10 10 0 0 1 10 10"/>
                                  </svg>
                                  Summarize
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Inline Preview */}
                        {isPreviewing && <InlinePreview doc={doc} />}

                        {/* Inline AI Summary */}
                        {showSummaryPanel && (
                          <SummaryPanel
                            state={summaryState}
                            onRegenerate={() => runSummarize(doc, true)}
                          />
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
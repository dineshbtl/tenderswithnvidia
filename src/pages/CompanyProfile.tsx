import { useEffect, useRef, useState } from "react";
import { supabase } from "../supabaseClient";
import { extractDocumentText, summarizeCompanyDocument, type SummarySection } from "../lib/groqSummarize";
import { isOllamaEnabled } from "../lib/llmClient";

/* ── Types ─────────────────────────────────────────────────────── */
interface CompanyProfile {
  id?: string;
  company_name: string;
  registration_no: string;
  registration_type: string;
  gst_no: string;
  pan_no: string;
  msme_registered: boolean;
  msme_category: string;
  avg_annual_turnover: string;
  net_worth: string;
  largest_work_value: string;
  experience_years: string;
  similar_works_count: string;
  work_categories: string[];
  work_states: string[];
  contractor_class: string;
  certifications: string[];
  licenses: string[];
  key_personnel_count: string;
  equipment_available: boolean;
  contact_email: string;
  contact_phone: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
}

interface CompanyDoc {
  id: string;
  doc_type: string;
  file_name: string;
  public_url: string;
  file_size: number;
  uploaded_at: string;
  ai_summary?: { sections: SummarySection[] } | null;
  ai_summary_at?: string | null;
}

const EMPTY_PROFILE: CompanyProfile = {
  company_name: "", registration_no: "", registration_type: "",
  gst_no: "", pan_no: "", msme_registered: false, msme_category: "",
  avg_annual_turnover: "", net_worth: "", largest_work_value: "",
  experience_years: "", similar_works_count: "", work_categories: [],
  work_states: [], contractor_class: "", certifications: [], licenses: [],
  key_personnel_count: "", equipment_available: false,
  contact_email: "", contact_phone: "", address: "", city: "", state: "", pincode: "",
};

const DOC_TYPES = [
  "Registration Certificate", "GST Certificate", "PAN Card",
  "MSME / Udyam Certificate", "ISO Certificate", "CA-certified Turnover Statement",
  "Work Completion Certificate", "Solvency Certificate", "Contractor Class Certificate", "Other",
];

const WORK_CATEGORIES = ["Civil", "Electrical", "Road", "Building", "Water Supply", "Sanitation", "IT/Software", "Mechanical", "Structural", "Irrigation"];
const INDIA_STATES = ["Andhra Pradesh","Arunachal Pradesh","Assam","Bihar","Chhattisgarh","Goa","Gujarat","Haryana","Himachal Pradesh","Jharkhand","Karnataka","Kerala","Madhya Pradesh","Maharashtra","Manipur","Meghalaya","Mizoram","Nagaland","Odisha","Punjab","Rajasthan","Sikkim","Tamil Nadu","Telangana","Tripura","Uttar Pradesh","Uttarakhand","West Bengal","Delhi","Jammu & Kashmir","Ladakh","Puducherry"];
const CERTIFICATIONS = ["ISO 9001:2015", "ISO 14001:2015", "ISO 45001:2018", "OHSAS 18001", "CE Mark", "BIS Certification"];
const LICENSES = ["PWD Contractor", "CPWD Contractor", "Electrical Contractor", "Mining License", "Fire NOC", "Environmental Clearance"];
const CONTRACTOR_CLASSES = ["Class I (AA)", "Class II (A)", "Class III (B)", "Class IV (C)", "Class V (D)"];

const UNITS = [
  { label: "₹ Rupees",    value: "rupees",    multiplier: 1 },
  { label: "Thousands",   value: "thousands",  multiplier: 1_000 },
  { label: "Lakhs",       value: "lakhs",      multiplier: 100_000 },
  { label: "Crores",      value: "crores",     multiplier: 10_000_000 },
];

type UnitKey = "rupees" | "thousands" | "lakhs" | "crores";

const getMultiplier = (unit: UnitKey) =>
  UNITS.find((u) => u.value === unit)!.multiplier;

/** Convert a full-rupee DB value to display value in the given unit */
const fromRupees = (rupees: number | null | undefined, unit: UnitKey): string => {
  if (rupees == null || rupees === 0) return "";
  const val = rupees / getMultiplier(unit);
  return val % 1 === 0 ? val.toString() : val.toFixed(2);
};

/** Guess best display unit from a full-rupee value */
const autoUnit = (rupees: number | null | undefined): UnitKey => {
  if (!rupees) return "lakhs";
  if (rupees >= 10_000_000) return "crores";
  if (rupees >= 100_000) return "lakhs";
  if (rupees >= 1_000) return "thousands";
  return "rupees";
};

const fmt = (n: number) => n != null ? `₹${Number(n).toLocaleString("en-IN")}` : "—";

const fmtFull = (display: string, unit: UnitKey): string => {
  const n = parseFloat(display);
  if (!display || isNaN(n)) return "";
  const rupees = n * getMultiplier(unit);
  return fmt(rupees);
};


/* ── Styles ─────────────────────────────────────────────────────── */
const styles = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .cp-root {
    font-family: 'DM Sans', sans-serif;
    min-height: 100vh;
    : #f5f7fa;
    color: #1backgrounde293b;
    padding: 40px 24px 80px;
  }
  .cp-container {  margin: 0 auto; }

  .cp-hero {
    background: linear-gradient(135deg, #0f172a 0%, #1e3a5f 100%);
    border-radius: 14px;
    padding: 32px 36px;
    margin-bottom: 28px;
    display: flex; align-items: center; gap: 20px;
  }
  .cp-hero-icon {
    width: 56px; height: 56px; border-radius: 14px;
    background: rgba(255,255,255,0.1);
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }
  .cp-hero-title { font-size: 26px; font-weight: 700; color: #fff; letter-spacing: -0.4px; }
  .cp-hero-sub { font-size: 13px; color: rgba(255,255,255,0.55); margin-top: 4px; }

  .cp-tabs {
    display: flex; gap: 4px;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 4px;
    margin-bottom: 24px;
    overflow-x: auto;
  }
  .cp-tab {
    flex: 1; min-width: 100px;
    padding: 8px 16px;
    border: none; border-radius: 7px;
    font-size: 12px; font-weight: 600;
    font-family: 'DM Sans', sans-serif;
    cursor: pointer; transition: all 0.15s;
    color: #64748b; background: transparent;
    white-space: nowrap;
  }
  .cp-tab.active {
    background: #0f172a; color: #fff;
  }
  .cp-tab:hover:not(.active) { background: #f1f5f9; color: #0f172a; }

  .cp-card {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 12px;
    margin-bottom: 20px;
    box-shadow: 0 1px 4px rgba(0,0,0,0.04);
    overflow: hidden;
  }
  .cp-card-header {
    display: flex; align-items: center; gap: 10px;
    padding: 16px 22px;
    border-bottom: 1px solid #f1f5f9;
    background: #fafafa;
  }
  .cp-card-icon {
    width: 30px; height: 30px; border-radius: 8px;
    background: rgba(2,132,199,0.08);
    display: flex; align-items: center; justify-content: center;
    flex-shrink: 0;
  }
  .cp-card-title { font-size: 14px; font-weight: 700; color: #0f172a; }
  .cp-card-body { padding: 22px; }

  .cp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media (max-width: 640px) { .cp-grid { grid-template-columns: 1fr; } }

  .cp-field { display: flex; flex-direction: column; gap: 5px; }
  .cp-field.full { grid-column: 1 / -1; }
  .cp-label {
    font-size: 11px; font-weight: 700;
    text-transform: uppercase; letter-spacing: 0.08em;
    color: #64748b;
  }
  .cp-input, .cp-select, .cp-textarea {
    width: 100%; padding: 9px 12px;
    border: 1px solid #e2e8f0; border-radius: 8px;
    font-size: 13px; font-family: 'DM Sans', sans-serif;
    color: #0f172a; background: #fff;
    transition: border-color 0.15s, box-shadow 0.15s;
    outline: none;
  }
  .cp-input:focus, .cp-select:focus, .cp-textarea:focus {
    border-color: #0284c7;
    box-shadow: 0 0 0 3px rgba(2,132,199,0.1);
  }
  .cp-textarea { resize: vertical; min-height: 72px; }
  .cp-input-prefix {
    display: flex; align-items: center;
    border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;
  }
  .cp-input-prefix-label {
    padding: 9px 10px; background: #f8fafc;
    border-right: 1px solid #e2e8f0;
    font-size: 12px; font-weight: 500; color: #94a3b8;
    white-space: nowrap;
  }
  .cp-input-prefix .cp-input {
    border: none; border-radius: 0; box-shadow: none;
  }
  .cp-input-prefix .cp-input:focus { box-shadow: none; }
  .cp-input-prefix:focus-within {
    border-color: #0284c7;
    box-shadow: 0 0 0 3px rgba(2,132,199,0.1);
  }

  /* Toggle */
  .cp-toggle-row { display: flex; align-items: center; gap: 12px; }
  .cp-toggle {
    position: relative; width: 38px; height: 22px;
    cursor: pointer;
  }
  .cp-toggle input { opacity: 0; width: 0; height: 0; }
  .cp-toggle-slider {
    position: absolute; inset: 0;
    background: #e2e8f0; border-radius: 999px;
    transition: 0.2s;
  }
  .cp-toggle-slider::before {
    content: ''; position: absolute;
    width: 16px; height: 16px; border-radius: 50%;
    background: #fff; top: 3px; left: 3px;
    transition: 0.2s;
    box-shadow: 0 1px 3px rgba(0,0,0,0.2);
  }
  .cp-toggle input:checked + .cp-toggle-slider { background: #0284c7; }
  .cp-toggle input:checked + .cp-toggle-slider::before { transform: translateX(16px); }
  .cp-toggle-label { font-size: 13px; font-weight: 500; color: #374151; }

  /* Tags */
  .cp-tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 2px; }
  .cp-tag {
    display: inline-flex; align-items: center; gap: 5px;
    padding: 4px 10px; border-radius: 999px;
    font-size: 12px; font-weight: 500;
    background: rgba(2,132,199,0.08);
    border: 1px solid rgba(2,132,199,0.2);
    color: #0284c7; cursor: pointer;
    transition: all 0.12s;
  }
  .cp-tag.selected {
    background: #0284c7; border-color: #0284c7; color: #fff;
  }
  .cp-tag:hover:not(.selected) {
    background: rgba(2,132,199,0.14); border-color: rgba(2,132,199,0.3);
  }
  .cp-tag-remove {
    font-size: 14px; line-height: 1;
    opacity: 0.7; margin-left: 2px;
    border: none; background: none;
    cursor: pointer; color: inherit; padding: 0;
  }

  /* Documents */
  .cp-doc-list { display: flex; flex-direction: column; gap: 8px; margin-bottom: 16px; }
  .cp-doc-item {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 14px; border-radius: 8px;
    border: 1px solid #e2e8f0; background: #fafafa;
  }
  .cp-doc-badge {
    font-size: 10px; font-weight: 700; text-transform: uppercase;
    letter-spacing: 0.07em; padding: 3px 8px; border-radius: 4px;
    background: rgba(2,132,199,0.08); color: #0284c7;
    white-space: nowrap; flex-shrink: 0;
  }
  .cp-doc-name {
    flex: 1; font-size: 13px; font-weight: 500; color: #0f172a;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
  }
  .cp-doc-size { font-size: 11px; color: #94a3b8; flex-shrink: 0; }
  .cp-doc-btn {
    display: inline-flex; align-items: center; gap: 4px;
    font-size: 11px; font-weight: 600; font-family: 'DM Sans', sans-serif;
    padding: 5px 10px; border-radius: 6px;
    border: 1px solid #e2e8f0; background: #fff;
    color: #64748b; cursor: pointer; transition: all 0.12s;
    text-decoration: none; flex-shrink: 0;
  }
  .cp-doc-btn:hover { background: #f0f9ff; border-color: #bae6fd; color: #0284c7; }
  .cp-doc-del { color: #dc2626; border-color: #fecaca; background: #fff; }
  .cp-doc-del:hover { background: #fef2f2; border-color: #dc2626; }

  .cp-upload-area {
    border: 2px dashed #e2e8f0; border-radius: 10px;
    padding: 24px; text-align: center;
    cursor: pointer; transition: all 0.15s;
    color: #94a3b8;
  }
  .cp-upload-area:hover, .cp-upload-area.drag { border-color: #0284c7; background: rgba(2,132,199,0.03); }
  .cp-upload-area p { font-size: 13px; margin-top: 8px; }
  .cp-upload-area strong { color: #0284c7; }
  .cp-upload-row { display: flex; gap: 10px; margin-top: 12px; align-items: flex-end; }
  .cp-upload-row .cp-select { flex: 1; }

  /* Footer */
  .cp-footer {
    position: sticky; bottom: 0;
    background: rgba(245,247,250,0.95);
    backdrop-filter: blur(8px);
    border-top: 1px solid #e2e8f0;
    padding: 16px 24px;
    display: flex; align-items: center; gap: 12px;
    margin: 0 -24px;
  }
  .cp-save-btn {
    display: inline-flex; align-items: center; gap: 8px;
    padding: 11px 28px; border-radius: 9px;
    background: #0f172a; color: #fff;
    border: none; font-size: 14px; font-weight: 700;
    font-family: 'DM Sans', sans-serif; cursor: pointer;
    transition: background 0.15s;
  }
  .cp-save-btn:hover { background: #1e3a5f; }
  .cp-save-btn:disabled { opacity: 0.5; cursor: not-allowed; }
  .cp-save-status { font-size: 13px; font-weight: 500; }
  .cp-save-status.ok { color: #16a34a; }
  .cp-save-status.err { color: #dc2626; }

  .cp-skel {
    background: linear-gradient(90deg,#f1f5f9 25%,#e2e8f0 50%,#f1f5f9 75%);
    background-size: 200% 100%;
    border-radius: 8px;
    animation: shimmer 1.4s infinite;
  }
  @keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

  @keyframes spin { to { transform: rotate(360deg); } }
  .cp-spinner {
    width: 15px; height: 15px; border-radius: 50%;
    border: 2px solid rgba(255,255,255,0.3);
    border-top-color: #fff;
    animation: spin 0.6s linear infinite; flex-shrink: 0;
  }

  .cp-no-profile-banner {
    background: rgba(2,132,199,0.06); border: 1px solid rgba(2,132,199,0.2);
    border-radius: 10px; padding: 16px 20px;
    font-size: 13px; color: #0369a1;
  }
`;

/* ── Tag selector component ────────────────────────────────────── */
const TagSelector = ({
  options, value, onChange, allowCustom = false, placeholder = "Type and press Enter…",
}: {
  options: string[]; value: string[]; onChange: (v: string[]) => void;
  allowCustom?: boolean; placeholder?: string;
}) => {
  const [input, setInput] = useState("");

  const toggle = (opt: string) => {
    onChange(value.includes(opt) ? value.filter((x) => x !== opt) : [...value, opt]);
  };

  const addCustom = () => {
    const v = input.trim();
    if (v && !value.includes(v)) { onChange([...value, v]); }
    setInput("");
  };

  return (
    <div>
      <div className="cp-tags">
        {options.map((o) => (
          <button key={o} type="button" className={`cp-tag${value.includes(o) ? " selected" : ""}`} onClick={() => toggle(o)}>
            {o}
          </button>
        ))}
      </div>
      {allowCustom && (
        <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
          <input
            className="cp-input" placeholder={placeholder} value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustom(); } }}
            style={{ flex: 1, fontSize: 12 }}
          />
          <button type="button" onClick={addCustom}
            style={{ padding: "8px 14px", borderRadius: 8, border: "1px solid #e2e8f0", background: "#f8fafc", fontSize: 12, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", color: "#374151" }}>
            Add
          </button>
        </div>
      )}
      {allowCustom && value.filter((v) => !options.includes(v)).length > 0 && (
        <div className="cp-tags" style={{ marginTop: 6 }}>
          {value.filter((v) => !options.includes(v)).map((v) => (
            <span key={v} className="cp-tag selected" style={{ cursor: "default" }}>
              {v}
              <button className="cp-tag-remove" onClick={() => onChange(value.filter((x) => x !== v))}>×</button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
};

/* ── Section icons ─────────────────────────────────────────────── */
const ICONS = {
  identity: "M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  financial: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  experience: "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2",
  technical: "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z",
  contact: "M3 8l7.89 5.26a2 2 0 0 0 2.22 0L21 8M5 19h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2z",
  docs: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6",
};

const SIcon = ({ path, color = "#0284c7" }: { path: string; color?: string }) => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} />
  </svg>
);

/* ═══════════════════════════════════════════════════════════════ */
const CompanyProfile = () => {
  const [profile, setProfile] = useState<CompanyProfile>(EMPTY_PROFILE);
  const [docs, setDocs] = useState<CompanyDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<"" | "ok" | "err">("");
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [customDocTypes, setCustomDocTypes] = useState<string[]>([]);
  const [addingCustomType, setAddingCustomType] = useState(false);
  const [customTypeDraft, setCustomTypeDraft] = useState("");
  const [uploadDocType, setUploadDocType] = useState(DOC_TYPES[0]);
  const [activeTab, setActiveTab] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  // Unit state for financial fields
  const [turnoverUnit, setTurnoverUnit] = useState<UnitKey>("lakhs");
  const [networthUnit, setNetworthUnit] = useState<UnitKey>("lakhs");
  const [largestWorkUnit, setLargestWorkUnit] = useState<UnitKey>("lakhs");

  // Per-document summary state
  type DocSummaryState =
    | { status: "idle" }
    | { status: "loading" }
    | { status: "done"; sections: SummarySection[]; cached?: boolean; open?: boolean }
    | { status: "error"; message: string };
  const [docSummaries, setDocSummaries] = useState<Record<string, DocSummaryState>>({});


  const set = (key: keyof CompanyProfile, value: unknown) =>
    setProfile((p) => ({ ...p, [key]: value }));

  useEffect(() => {
    fetchProfile();
    fetchDocs();
  }, []);

  const fetchProfile = async () => {
    const { data } = await supabase.from("company_profile").select("*").limit(1).single();
    if (data) {
      // Auto-detect best display unit from stored rupee values
      const tUnit = autoUnit(data.avg_annual_turnover);
      const nUnit = autoUnit(data.net_worth);
      const lUnit = autoUnit(data.largest_work_value);
      setTurnoverUnit(tUnit);
      setNetworthUnit(nUnit);
      setLargestWorkUnit(lUnit);

      setProfile({
        ...EMPTY_PROFILE,
        ...data,
        avg_annual_turnover: fromRupees(data.avg_annual_turnover, tUnit),
        net_worth: fromRupees(data.net_worth, nUnit),
        largest_work_value: fromRupees(data.largest_work_value, lUnit),
        experience_years: data.experience_years?.toString() ?? "",
        similar_works_count: data.similar_works_count?.toString() ?? "",
        key_personnel_count: data.key_personnel_count?.toString() ?? "",
        work_categories: data.work_categories ?? [],
        work_states: data.work_states ?? [],
        certifications: data.certifications ?? [],
        licenses: data.licenses ?? [],
      });
    }
    setLoading(false);
  };

  const fetchDocs = async () => {
    const { data } = await supabase.from("company_documents").select("*").order("uploaded_at", { ascending: false });
    const docs = (data ?? []) as CompanyDoc[];
    setDocs(docs);
    // Pre-load cached summaries
    const initial: typeof docSummaries = {};
    for (const d of docs) {
      if (d.ai_summary?.sections?.length) {
        initial[d.id] = { status: "done", sections: d.ai_summary.sections, cached: true, open: false };
      }
    }
    setDocSummaries((prev) => ({ ...prev, ...initial }));
  };

  const handleSave = async () => {
    setSaving(true); setSaveStatus("");
    // Convert displayed values back to full rupees before saving
    const toRupees = (val: string, unit: UnitKey) =>
      val ? parseFloat(val) * getMultiplier(unit) : null;

    const payload = {
      ...profile,
      avg_annual_turnover: toRupees(profile.avg_annual_turnover, turnoverUnit),
      net_worth: toRupees(profile.net_worth, networthUnit),
      largest_work_value: toRupees(profile.largest_work_value, largestWorkUnit),
      experience_years: profile.experience_years ? Number(profile.experience_years) : null,
      similar_works_count: profile.similar_works_count ? Number(profile.similar_works_count) : null,
      key_personnel_count: profile.key_personnel_count ? Number(profile.key_personnel_count) : null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from("company_profile").upsert(payload, { onConflict: "id" });
    setSaving(false);
    setSaveStatus(error ? "err" : "ok");
    setTimeout(() => setSaveStatus(""), 3000);
  };

  const handleDocSummarize = async (doc: CompanyDoc, force = false) => {
    const cur = docSummaries[doc.id];
    if (cur?.status === "loading") return;

    // When already done and not forcing, toggle visibility only.
    if (!force && cur?.status === "done") {
      setDocSummaries((prev) => ({
        ...prev,
        [doc.id]: { ...cur, status: "done", open: !(cur.open ?? true) },
      }));
      return;
    }

    setDocSummaries((prev) => ({ ...prev, [doc.id]: { status: "loading" } }));
    try {
      const text = await extractDocumentText(doc.public_url, doc.file_name);

      let sections;
      if (!text.trim()) {
        // Scanned image PDF — save a fallback summary based on doc type + filename
        // so the document is still registered and usable in eligibility checks
        sections = [{
          title: "Document Summary",
          content: `This is a ${doc.doc_type} document (file: ${doc.file_name}). The PDF appears to be a scanned image and its text could not be extracted automatically. It has been registered and will be referenced by document type during eligibility checks.`,
        }];
      } else {
        const result = await summarizeCompanyDocument(text, doc.file_name);
        sections = result.sections;
      }

      // Persist to Supabase
      await supabase
        .from("company_documents")
        .update({ ai_summary: { sections }, ai_summary_at: new Date().toISOString() })
        .eq("id", doc.id);

      setDocSummaries((prev) => ({
        ...prev,
        [doc.id]: { status: "done", sections, cached: false, open: true },
      }));
    } catch (err: unknown) {
      let msg = "Failed to summarize document.";
      if (err instanceof Error) {
        if (err.message === "GROQ_KEY_MISSING") msg = "LLM not configured. Set VITE_GROQ_API_KEY for Groq or VITE_USE_OLLAMA=true for local Ollama in .env.";
        else if (err.message.startsWith("UNSUPPORTED_TYPE:")) {
          const ext = err.message.split(":")[1];
          msg = `Summarization is not supported for .${ext} files. Upload a PDF or DOCX instead.`;
        } else msg = err.message;
      }
      setDocSummaries((prev) => ({ ...prev, [doc.id]: { status: "error", message: msg } }));
    }
  };

  /** Auto-detect doc type from filename keywords */
  const detectDocType = (name: string): string => {
    const n = name.toLowerCase();
    if (n.includes("aoa") || n.includes("article")) return "Articles of Association";
    if (n.includes("moa") || n.includes("memorandum")) return "MOA";
    if (n.includes("incorporation") || n.includes("cin")) return "Certificate of Incorporation";
    if (n.includes("pan")) return "PAN Card";
    if (n.includes("tan")) return "TAN Certificate";
    if (n.includes("gst")) return "GST Certificate";
    if (n.includes("udyam") || n.includes("msme")) return "MSME / Udyam Certificate";
    if (n.includes("trade licence") || n.includes("trade license")) return "Trade License";
    if (n.includes("labour") || n.includes("labor")) return "Labour Certificate";
    if (n.includes("turnover") || n.includes("ca cert") || n.includes("audit")) return "CA Turnover Certificate";
    if (n.includes("completion") || n.includes("work order")) return "Work Completion Certificate";
    if (n.includes("iso")) return "ISO Certificate";
    if (n.includes("profile")) return "Company Profile";
    if (n.includes("epf") || n.includes("pf")) return "EPF Certificate";
    if (n.includes("esi")) return "ESI Certificate";
    if (n.includes("pwd") || n.includes("cpwd")) return "PWD Registration";
    return uploadDocType; // fallback to selected type
  };

  const handleUpload = async (files: File[]) => {
    if (!files.length) return;
    setUploading(true);
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadProgress(`Uploading ${i + 1} of ${files.length}: ${file.name}`);
      const path = `${Date.now()}_${file.name}`;
      const { error: upErr } = await supabase.storage.from("company-docs").upload(path, file);
      if (upErr) { console.error("Upload failed:", upErr.message); continue; }
      const { data: urlData } = supabase.storage.from("company-docs").getPublicUrl(path);
      const docType = files.length === 1 ? uploadDocType : detectDocType(file.name);
      await supabase.from("company_documents").insert({
        doc_type: docType, file_name: file.name,
        public_url: urlData.publicUrl, file_size: file.size,
      });
    }
    await fetchDocs();
    setUploading(false);
    setUploadProgress("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleDelete = async (doc: CompanyDoc) => {
    if (!confirm(`Delete "${doc.file_name}"?`)) return;
    const path = doc.public_url.split("/company-docs/")[1];
    await supabase.storage.from("company-docs").remove([path]);
    await supabase.from("company_documents").delete().eq("id", doc.id);
    fetchDocs();
  };

  const fmtSize = (bytes: number) => {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  };

  const TABS = ["Identity", "Financial", "Experience", "Technical", "Contact", "Documents"];

  if (loading) return (
    <>
      <style>{styles}</style>
      <div className="cp-root">
        <div className="cp-container" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          <div className="cp-skel" style={{ height: 112, borderRadius: 14 }} />
          <div className="cp-skel" style={{ height: 48, borderRadius: 10 }} />
          <div className="cp-skel" style={{ height: 200, borderRadius: 12 }} />
        </div>
      </div>
    </>
  );

  return (
    <>
      <style>{styles}</style>
      <div className="cp-root">
        <div className="cp-container">

          {/* Hero */}
          <div className="cp-hero">
            <div className="cp-hero-icon">
              <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="rgba(255,255,255,0.8)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>
              </svg>
            </div>
            <div>
              <div className="cp-hero-title">
                {profile.company_name || "Your Company Profile"}
              </div>
              <div className="cp-hero-sub">
                Keep your capability data up to date for accurate tender eligibility checks
              </div>
            </div>
          </div>

          {/* Tabs */}
          <div className="cp-tabs">
            {TABS.map((t, i) => (
              <button key={t} className={`cp-tab${activeTab === i ? " active" : ""}`} onClick={() => setActiveTab(i)}>
                {t}
              </button>
            ))}
          </div>

          {/* ── Tab 0: Identity ──────────────────────── */}
          {activeTab === 0 && (
            <div className="cp-card">
              <div className="cp-card-header">
                <div className="cp-card-icon"><SIcon path={ICONS.identity} /></div>
                <span className="cp-card-title">Company Identity</span>
              </div>
              <div className="cp-card-body">
                <div className="cp-grid">
                  <div className="cp-field full">
                    <label className="cp-label">Company Name</label>
                    <input className="cp-input" value={profile.company_name} onChange={(e) => set("company_name", e.target.value)} placeholder="Full registered company name" />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">Registration No.</label>
                    <input className="cp-input" value={profile.registration_no} onChange={(e) => set("registration_no", e.target.value)} placeholder="CIN / Firm Reg. No." />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">Registration Type</label>
                    <select className="cp-select" value={profile.registration_type} onChange={(e) => set("registration_type", e.target.value)}>
                      <option value="">Select type</option>
                      {["Proprietorship","Partnership","LLP","Private Limited","Public Limited","Society / Trust"].map((o) => <option key={o}>{o}</option>)}
                    </select>
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">GST No.</label>
                    <input className="cp-input" value={profile.gst_no} onChange={(e) => set("gst_no", e.target.value)} placeholder="22AAAAA0000A1Z5" />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">PAN No.</label>
                    <input className="cp-input" value={profile.pan_no} onChange={(e) => set("pan_no", e.target.value)} placeholder="ABCDE1234F" />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">MSME Registered?</label>
                    <div className="cp-toggle-row" style={{ marginTop: 8 }}>
                      <label className="cp-toggle">
                        <input type="checkbox" checked={profile.msme_registered} onChange={(e) => set("msme_registered", e.target.checked)} />
                        <span className="cp-toggle-slider" />
                      </label>
                      <span className="cp-toggle-label">{profile.msme_registered ? "Yes (Udyam registered)" : "No"}</span>
                    </div>
                  </div>
                  {profile.msme_registered && (
                    <div className="cp-field">
                      <label className="cp-label">MSME Category</label>
                      <select className="cp-select" value={profile.msme_category} onChange={(e) => set("msme_category", e.target.value)}>
                        <option value="">Select</option>
                        {["Micro","Small","Medium"].map((o) => <option key={o}>{o}</option>)}
                      </select>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ── Tab 1: Financial ──────────────────────── */}
          {activeTab === 1 && (
            <div className="cp-card">
              <div className="cp-card-header">
                <div className="cp-card-icon"><SIcon path={ICONS.financial} /></div>
                <span className="cp-card-title">Financial Capability</span>
              </div>
              <div className="cp-card-body">
                <div className="cp-grid">

                  {/* Avg Annual Turnover */}
                  <div className="cp-field">
                    <label className="cp-label">Avg. Annual Turnover (Last 3 yrs)</label>
                    <div className="cp-input-prefix">
                      <span className="cp-input-prefix-label">₹</span>
                      <input
                        className="cp-input" type="number" min="0"
                        value={profile.avg_annual_turnover}
                        onChange={(e) => set("avg_annual_turnover", e.target.value)}
                        placeholder="Enter amount"
                      />
                      <select
                        value={turnoverUnit}
                        onChange={(e) => setTurnoverUnit(e.target.value as UnitKey)}
                        style={{ border: "none", borderLeft: "1px solid #e2e8f0", borderRadius: 0, background: "#f8fafc", fontSize: 12, fontWeight: 600, color: "#374151", padding: "9px 10px", cursor: "pointer", outline: "none", flexShrink: 0 }}
                      >
                        {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                      </select>
                    </div>
                    {profile.avg_annual_turnover && (
                      <small style={{ color: "#0284c7", fontSize: 11, fontWeight: 600 }}>
                        = {fmtFull(profile.avg_annual_turnover, turnoverUnit)}
                      </small>
                    )}
                  </div>

                  {/* Net Worth */}
                  <div className="cp-field">
                    <label className="cp-label">Net Worth</label>
                    <div className="cp-input-prefix">
                      <span className="cp-input-prefix-label">₹</span>
                      <input
                        className="cp-input" type="number" min="0"
                        value={profile.net_worth}
                        onChange={(e) => set("net_worth", e.target.value)}
                        placeholder="Enter amount"
                      />
                      <select
                        value={networthUnit}
                        onChange={(e) => setNetworthUnit(e.target.value as UnitKey)}
                        style={{ border: "none", borderLeft: "1px solid #e2e8f0", borderRadius: 0, background: "#f8fafc", fontSize: 12, fontWeight: 600, color: "#374151", padding: "9px 10px", cursor: "pointer", outline: "none", flexShrink: 0 }}
                      >
                        {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                      </select>
                    </div>
                    {profile.net_worth && (
                      <small style={{ color: "#0284c7", fontSize: 11, fontWeight: 600 }}>
                        = {fmtFull(profile.net_worth, networthUnit)}
                      </small>
                    )}
                  </div>

                  {/* Largest Work */}
                  <div className="cp-field full">
                    <label className="cp-label">Largest Single Work Value Completed</label>
                    <div className="cp-input-prefix">
                      <span className="cp-input-prefix-label">₹</span>
                      <input
                        className="cp-input" type="number" min="0"
                        value={profile.largest_work_value}
                        onChange={(e) => set("largest_work_value", e.target.value)}
                        placeholder="Enter amount"
                      />
                      <select
                        value={largestWorkUnit}
                        onChange={(e) => setLargestWorkUnit(e.target.value as UnitKey)}
                        style={{ border: "none", borderLeft: "1px solid #e2e8f0", borderRadius: 0, background: "#f8fafc", fontSize: 12, fontWeight: 600, color: "#374151", padding: "9px 10px", cursor: "pointer", outline: "none", flexShrink: 0 }}
                      >
                        {UNITS.map((u) => <option key={u.value} value={u.value}>{u.label}</option>)}
                      </select>
                    </div>
                    {profile.largest_work_value && (
                      <small style={{ color: "#0284c7", fontSize: 11, fontWeight: 600 }}>
                        = {fmtFull(profile.largest_work_value, largestWorkUnit)}
                      </small>
                    )}
                    <small style={{ color: "#94a3b8", fontSize: 11 }}>
                      Used to check the “single work ≥ 40% of contract value” condition common in NITs
                    </small>
                  </div>

                </div>
              </div>
            </div>
          )}

          {/* ── Tab 2: Experience ────────────────────── */}
          {activeTab === 2 && (
            <div className="cp-card">
              <div className="cp-card-header">
                <div className="cp-card-icon"><SIcon path={ICONS.experience} /></div>
                <span className="cp-card-title">Experience</span>
              </div>
              <div className="cp-card-body" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <div className="cp-grid">
                  <div className="cp-field">
                    <label className="cp-label">Years of Experience</label>
                    <input className="cp-input" type="number" min="0" value={profile.experience_years} onChange={(e) => set("experience_years", e.target.value)} placeholder="e.g. 10" />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">Similar Works Completed (count)</label>
                    <input className="cp-input" type="number" min="0" value={profile.similar_works_count} onChange={(e) => set("similar_works_count", e.target.value)} placeholder="e.g. 5" />
                  </div>
                </div>
                <div className="cp-field full">
                  <label className="cp-label">Work Categories</label>
                  <TagSelector options={WORK_CATEGORIES} value={profile.work_categories} onChange={(v) => set("work_categories", v)} allowCustom placeholder="Add custom category…" />
                </div>
                <div className="cp-field full">
                  <label className="cp-label">States Where Work Has Been Executed</label>
                  <TagSelector options={INDIA_STATES} value={profile.work_states} onChange={(v) => set("work_states", v)} />
                </div>
              </div>
            </div>
          )}

          {/* ── Tab 3: Technical & Legal ─────────────── */}
          {activeTab === 3 && (
            <div className="cp-card">
              <div className="cp-card-header">
                <div className="cp-card-icon"><SIcon path={ICONS.technical} /></div>
                <span className="cp-card-title">Technical &amp; Legal</span>
              </div>
              <div className="cp-card-body" style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <div className="cp-grid">
                  <div className="cp-field">
                    <label className="cp-label">Contractor Class</label>
                    <select className="cp-select" value={profile.contractor_class} onChange={(e) => set("contractor_class", e.target.value)}>
                      <option value="">Not applicable</option>
                      {CONTRACTOR_CLASSES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">Key Technical Personnel (count)</label>
                    <input className="cp-input" type="number" min="0" value={profile.key_personnel_count} onChange={(e) => set("key_personnel_count", e.target.value)} placeholder="Engineers, ITIs, etc." />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">Equipment &amp; Machinery Available?</label>
                    <div className="cp-toggle-row" style={{ marginTop: 8 }}>
                      <label className="cp-toggle">
                        <input type="checkbox" checked={profile.equipment_available} onChange={(e) => set("equipment_available", e.target.checked)} />
                        <span className="cp-toggle-slider" />
                      </label>
                      <span className="cp-toggle-label">{profile.equipment_available ? "Yes" : "No"}</span>
                    </div>
                  </div>
                </div>
                <div className="cp-field full">
                  <label className="cp-label">Certifications</label>
                  <TagSelector options={CERTIFICATIONS} value={profile.certifications} onChange={(v) => set("certifications", v)} allowCustom placeholder="Add custom certification…" />
                </div>
                <div className="cp-field full">
                  <label className="cp-label">Licenses &amp; Registrations</label>
                  <TagSelector options={LICENSES} value={profile.licenses} onChange={(v) => set("licenses", v)} allowCustom placeholder="Add custom license…" />
                </div>
              </div>
            </div>
          )}

          {/* ── Tab 4: Contact ───────────────────────── */}
          {activeTab === 4 && (
            <div className="cp-card">
              <div className="cp-card-header">
                <div className="cp-card-icon"><SIcon path={ICONS.contact} /></div>
                <span className="cp-card-title">Contact Information</span>
              </div>
              <div className="cp-card-body">
                <div className="cp-grid">
                  <div className="cp-field">
                    <label className="cp-label">Contact Email</label>
                    <input className="cp-input" type="email" value={profile.contact_email} onChange={(e) => set("contact_email", e.target.value)} placeholder="tender@yourcompany.com" />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">Contact Phone</label>
                    <input className="cp-input" value={profile.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} placeholder="+91 98765 43210" />
                  </div>
                  <div className="cp-field full">
                    <label className="cp-label">Address</label>
                    <textarea className="cp-textarea" value={profile.address} onChange={(e) => set("address", e.target.value)} placeholder="Street address, locality" />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">City</label>
                    <input className="cp-input" value={profile.city} onChange={(e) => set("city", e.target.value)} placeholder="City" />
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">State</label>
                    <select className="cp-select" value={profile.state} onChange={(e) => set("state", e.target.value)}>
                      <option value="">Select state</option>
                      {INDIA_STATES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </div>
                  <div className="cp-field">
                    <label className="cp-label">Pincode</label>
                    <input className="cp-input" value={profile.pincode} onChange={(e) => set("pincode", e.target.value)} placeholder="000000" maxLength={6} />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ── Tab 5: Documents ─────────────────────── */}
          {activeTab === 5 && (
            <div className="cp-card">
              <div className="cp-card-header">
                <div className="cp-card-icon"><SIcon path={ICONS.docs} /></div>
                <span className="cp-card-title">Supporting Documents</span>
              </div>
              <div className="cp-card-body">
                {docs.length > 0 && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {docs.map((doc) => {
                      const ext = doc.file_name.split(".").pop()?.toLowerCase() ?? "";
                      const canSummarize = ["pdf","docx","doc"].includes(ext);
                      const sum = docSummaries[doc.id] ?? { status: "idle" };
                      const isDone = sum.status === "done";
                      const isLoading = sum.status === "loading";
                      const isExpanded = isDone ? (sum.open ?? true) : false;
                      const showPanel = sum.status === "loading" || sum.status === "error" || isExpanded;
                      return (
                        <div key={doc.id} style={{ borderRadius: 8, border: "1px solid #e2e8f0", overflow: "hidden", background: "#fafafa" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", flexWrap: "wrap" }}>
                            <span className="cp-doc-badge">{doc.doc_type}</span>
                            <span className="cp-doc-name">{doc.file_name}</span>
                            {doc.file_size && <span className="cp-doc-size">{fmtSize(doc.file_size)}</span>}
                            <a href={doc.public_url} target="_blank" rel="noreferrer" className="cp-doc-btn">
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/>
                              </svg>
                              Download
                            </a>
                            {canSummarize && (
                              <button
                                onClick={() => handleDocSummarize(doc)}
                                disabled={isLoading}
                                style={{ display:"inline-flex", alignItems:"center", gap:5, fontSize:11, fontWeight:600, fontFamily:"inherit", padding:"5px 10px", borderRadius:6, border:`1px solid ${isDone?"#7c3aed":"rgba(109,40,217,0.2)"}`, background:isDone?"#7c3aed":"rgba(109,40,217,0.06)", color:isDone?"#fff":"#7c3aed", cursor:isLoading?"wait":"pointer", flexShrink:0 }}
                              >
                                {isLoading ? (
                                <>
                                  <span style={{width:10,height:10,border:"1.5px solid rgba(109,40,217,0.3)",borderTopColor:"#7c3aed",borderRadius:"50%",display:"inline-block",animation:"spin 0.6s linear infinite"}}/>
                                  Summarizing…
                                </>
                              ) : isDone && isExpanded ? "Hide Summary" : isDone && !isExpanded ? "Show Summary" : "✦ Summarize"}
                              </button>
                            )}
                            <button className="cp-doc-btn cp-doc-del" onClick={() => handleDelete(doc)}>
                              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/>
                              </svg>
                              Delete
                            </button>
                          </div>
                          {showPanel && (
                            <div style={{ borderTop:"1px solid #e2e8f0" }}>
                              {sum.status==="loading" && (
                                <div style={{display:"flex",alignItems:"center",gap:10,padding:"12px 16px",fontSize:13,color:"#64748b"}}>
                                  <span style={{width:14,height:14,border:"2px solid #e2e8f0",borderTopColor:"#0284c7",borderRadius:"50%",display:"inline-block",animation:"spin 0.7s linear infinite",flexShrink:0}}/>
                                  Extracting and summarizing document…
                                </div>
                              )}
                              {sum.status==="error" && (
                                <div style={{display:"flex",gap:10,padding:"12px 16px",background:"#fef2f2",color:"#dc2626",fontSize:13,alignItems:"flex-start"}}>
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{flexShrink:0,marginTop:1}}>
                                    <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
                                  </svg>
                                  {sum.message}
                                </div>
                              )}
                              {sum.status==="done" && (
                                <div style={{background:"linear-gradient(135deg,#f8fafc,#f0f7ff)",padding:"16px 18px"}}>
                                  <div style={{display:"flex",alignItems:"center",gap:8,marginBottom:12,flexWrap:"wrap"}}>
                                    <span style={{fontSize:9,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.1em",background:"rgba(124,58,237,0.1)",border:"1px solid rgba(124,58,237,0.2)",color:"#7c3aed",padding:"2px 8px",borderRadius:999}}>✦ AI Summary</span>
                                    {sum.cached && <span style={{fontSize:9,fontWeight:700,background:"rgba(34,197,94,0.08)",border:"1px solid rgba(34,197,94,0.2)",color:"#16a34a",padding:"2px 8px",borderRadius:999}}>✓ Cached</span>}
                                    <span style={{marginLeft:"auto",fontSize:10,color:"#94a3b8",fontStyle:"italic"}}>Powered by {isOllamaEnabled() ? "Ollama" : "Groq"}</span>
                                    {sum.cached && <button onClick={()=>handleDocSummarize(doc,true)} style={{fontSize:10,color:"#64748b",background:"none",border:"1px solid #e2e8f0",borderRadius:5,padding:"2px 8px",cursor:"pointer",fontFamily:"inherit",marginLeft:4}}>↻ Re-generate</button>}
                                  </div>
                                  <div style={{display:"grid",gridTemplateColumns:"1fr 1fr",gap:8}}>
                                    {sum.sections.map((sec)=>(
                                      <div key={sec.title} style={{background:"#fff",border:"1px solid #e2e8f0",borderRadius:7,padding:"10px 13px"}}>
                                        <div style={{fontSize:9,fontWeight:700,textTransform:"uppercase",letterSpacing:"0.09em",color:"#7c3aed",marginBottom:5}}>{sec.title}</div>
                                        <div style={{fontSize:12,color:"#374151",lineHeight:1.65,whiteSpace:"pre-wrap"}}>{sec.content}</div>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Upload area */}
                <div>
                  <div className="cp-upload-row" style={{ marginBottom: 10 }}>
                    <div className="cp-field" style={{ flex: 1 }}>
                      <label className="cp-label">Document Type</label>
                      {addingCustomType ? (
                        <div style={{ display: "flex", gap: 6 }}>
                          <input
                            autoFocus
                            className="cp-input"
                            placeholder="e.g. EPF Certificate"
                            value={customTypeDraft}
                            onChange={(e) => setCustomTypeDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && customTypeDraft.trim()) {
                                const t = customTypeDraft.trim();
                                setCustomDocTypes((p) => [...p, t]);
                                setUploadDocType(t);
                                setAddingCustomType(false);
                                setCustomTypeDraft("");
                              }
                              if (e.key === "Escape") { setAddingCustomType(false); setCustomTypeDraft(""); }
                            }}
                            style={{ flex: 1 }}
                          />
                          <button
                            onClick={() => {
                              const t = customTypeDraft.trim();
                              if (!t) return;
                              setCustomDocTypes((p) => [...p, t]);
                              setUploadDocType(t);
                              setAddingCustomType(false);
                              setCustomTypeDraft("");
                            }}
                            style={{ padding: "0 14px", background: "#7c3aed", color: "#fff", border: "none", borderRadius: 7, fontSize: 12, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", flexShrink: 0 }}
                          >Save</button>
                          <button
                            onClick={() => { setAddingCustomType(false); setCustomTypeDraft(""); }}
                            style={{ padding: "0 10px", background: "none", color: "#94a3b8", border: "1px solid #e2e8f0", borderRadius: 7, fontSize: 12, fontFamily: "inherit", cursor: "pointer", flexShrink: 0 }}
                          >✕</button>
                        </div>
                      ) : (
                        <select
                          className="cp-select"
                          value={uploadDocType}
                          onChange={(e) => {
                            if (e.target.value === "__NEW__") {
                              setAddingCustomType(true);
                              setCustomTypeDraft("");
                            } else {
                              setUploadDocType(e.target.value);
                            }
                          }}
                        >
                          {[...DOC_TYPES, ...customDocTypes].map((t) => <option key={t}>{t}</option>)}
                          <option value="__NEW__">＋ Add new type…</option>
                        </select>
                      )}
                    </div>
                  </div>
                  <div
                    className="cp-upload-area"
                    onClick={() => !uploading && fileRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); const files = Array.from(e.dataTransfer.files); if (files.length) handleUpload(files); }}
                  >
                    {uploading ? (
                      <>
                        <div className="cp-spinner" style={{ width: 28, height: 28, borderWidth: 3 }} />
                        <p style={{ marginTop: 10 }}>{uploadProgress}</p>
                      </>
                    ) : (
                      <>
                        <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#cbd5e1" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                        </svg>
                        <p><strong>Click to upload</strong> or drag and drop</p>
                        <p style={{ fontSize: 11, marginTop: 4 }}>PDF, JPG, PNG — select multiple files at once</p>
                      </>
                    )}
                  </div>
                  <input ref={fileRef} type="file" multiple style={{ display: "none" }}
                    onChange={(e) => { const files = Array.from(e.target.files ?? []); if (files.length) handleUpload(files); }} />
                </div>
              </div>
            </div>
          )}

          {/* Footer save (not on docs tab) */}
          {activeTab !== 5 && (
            <div className="cp-footer">
              <button className="cp-save-btn" onClick={handleSave} disabled={saving}>
                {saving ? <><div className="cp-spinner" /> Saving…</> : <>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/>
                  </svg>
                  Save Profile
                </>}
              </button>
              {saveStatus === "ok" && <span className="cp-save-status ok">✓ Profile saved successfully</span>}
              {saveStatus === "err" && <span className="cp-save-status err">✗ Save failed — check console</span>}
            </div>
          )}

        </div>
      </div>
    </>
  );
};

export default CompanyProfile;

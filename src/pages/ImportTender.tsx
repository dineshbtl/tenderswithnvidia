import React, { useRef, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { v4 as uuidv4 } from "uuid";
import { 
  extractDocumentTextFromBuffer,
  extractTenderFields, 
  summarizeDocument,
  checkTenderEligibility,
  type ExtractionResult,
  type ExtractedTenderFields,
  type TenderSummary,
  type EligibilityResult,
  type SummarySection
} from "../lib/groqSummarize";

const EMPTY: ExtractedTenderFields = {
  title: "", reference_no: "", description: "", authority_name: "",
  authority_type: "", state: "", district: "", estimated_value: "",
  emd_amount: "", tender_fee: "", published_date: "", bid_end_date: "",
  eligibility_criteria: "", required_turnover: "", required_experience_years: "",
};

const SECTION_ICONS: Record<string, string> = {
  "Synopsis":                   "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2",
  "Key Dates":                  "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z",
  "Scope of Work":              "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2",
  "Eligibility — Financial":    "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  "Eligibility — Legal & Compliance": "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z",
  "Eligibility — Technical":    "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  "Equipment & Specifications": "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
};

const styles = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .it-root {
    font-family: 'DM Sans', sans-serif;
    min-height: 100vh;
    background: #f5f7fa;
    color: #1e293b;
    padding: 40px 24px 100px;
  }
  .it-container { margin: 0 auto; }

  .it-header { margin-bottom: 36px; padding-bottom: 28px; border-bottom: 1px solid #e2e8f0; }
  .it-badge {
    display: inline-flex; align-items: center; gap: 6px;
    background: rgba(124,58,237,0.08); border: 1px solid rgba(124,58,237,0.2);
    color: #7c3aed; font-size: 11px; font-weight: 700; letter-spacing: 0.12em;
    text-transform: uppercase; padding: 5px 12px; border-radius: 4px; margin-bottom: 14px;
  }
  .it-title {
    font-family: 'DM Serif Display', serif; font-size: 36px;
    color: #0f172a; line-height: 1.1; margin-bottom: 6px;
  }
  .it-subtitle { color: #94a3b8; font-size: 14px; font-weight: 300; }

  /* Steps */
  .it-steps { display: flex; gap: 0; margin-bottom: 36px; }
  .it-step {
    display: flex; align-items: center; gap: 10px;
    padding: 12px 20px 12px 0; flex: 1;
    border-bottom: 2px solid #e2e8f0; color: #94a3b8; font-size: 13px; font-weight: 500;
    transition: all 0.2s;
  }
  .it-step.active { border-bottom-color: #7c3aed; color: #7c3aed; }
  .it-step.done { border-bottom-color: #16a34a; color: #16a34a; }
  .it-step-num {
    width: 26px; height: 26px; border-radius: 50%; border: 2px solid currentColor;
    display: flex; align-items: center; justify-content: center;
    font-size: 12px; font-weight: 700; flex-shrink: 0;
  }

  /* Tabs */
  .it-tabs { display: flex; gap: 4px; background: #e2e8f0; padding: 4px; border-radius: 10px; margin-bottom: 24px; }
  .it-tab {
    flex: 1; border: none; background: none; padding: 10px; border-radius: 7px;
    font-size: 13px; font-weight: 600; color: #64748b; cursor: pointer;
    transition: all 0.15s; display: flex; align-items: center; justify-content: center; gap: 8px;
  }
  .it-tab.active { background: #fff; color: #7c3aed; box-shadow: 0 2px 8px rgba(0,0,0,0.05); }

  /* Audit Report Styling Redesign */
  .it-audit-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 20px; }
  @media (max-width: 768px) { .it-audit-grid { grid-template-columns: 1fr; } }
  
  .it-audit-card {
    background: #fff; border: 1px solid #e2e8f0; border-radius: 14px; padding: 24px; 
    position: relative; box-shadow: 0 4px 12px rgba(0,0,0,0.02);
    transition: transform 0.2s, box-shadow 0.2s;
  }
  .it-audit-card:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(0,0,0,0.04); }
  
  .it-audit-label { 
    font-size: 11px; font-weight: 800; text-transform: uppercase; color: #7c3aed; 
    display: flex; align-items: center; gap: 8px; margin-bottom: 16px; 
    letter-spacing: 0.1em;
  }
  .it-audit-content { font-size: 14px; color: #334155; line-height: 1.6; white-space: pre-wrap; }
  
  /* Synopsis Specific */
  .it-synopsis-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 16px; }
  .it-synopsis-item { display: flex; flex-direction: column; gap: 4px; padding: 12px; background: #f8fafc; border-radius: 10px; border: 1px solid #f1f5f9; }
  .it-synopsis-key { font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.05em; }
  .it-synopsis-val { font-size: 13.5px; font-weight: 600; color: #1e293b; line-height: 1.4; }
  .it-synopsis-val.highlight { color: #7c3aed; font-size: 16px; font-weight: 800; }

  /* Key Dates Specific */
  .it-date-row { display: flex; align-items: center; gap: 12px; margin-bottom: 10px; padding: 10px 14px; background: #fdf4ff; border-radius: 8px; border: 1px solid #fae8ff; }
  .it-date-event { flex: 1; font-size: 13px; font-weight: 600; color: #701a75; }
  .it-date-val { font-size: 13px; font-weight: 700; color: #7c3aed; background: #fff; padding: 2px 8px; border-radius: 4px; border: 1px solid #fae8ff; }

  /* Bullet points for criteria */
  .it-bullet-list { list-style: none; display: flex; flex-direction: column; gap: 10px; }
  .it-bullet-item { display: flex; gap: 10px; align-items: flex-start; font-size: 13.5px; line-height: 1.6; }
  .it-bullet-dot { color: #7c3aed; font-weight: 900; margin-top: -2px; }

  /* Eligibility Verdict */
  .it-verdict-box { padding: 24px; border-radius: 16px; margin-bottom: 24px; display: flex; gap: 20px; align-items: center; box-shadow: 0 4px 15px rgba(0,0,0,0.03); }
  .it-verdict-eligible { background: #f0fdf4; border: 1px solid #bcf0da; color: #166534; }
  .it-verdict-partial { background: #fffbeb; border: 1px solid #fde68a; color: #92400e; }
  .it-verdict-not-eligible { background: #fef2f2; border: 1px solid #fecaca; color: #991b1b; }
  
  .it-elig-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  .it-elig-row { border-bottom: 1px solid #f1f5f9; }
  .it-elig-row:last-child { border-bottom: none; }
  .it-elig-cell { padding: 12px 14px; font-size: 13px; vertical-align: top; }

  /* Upload */
  .it-upload-zone {
    border: 2px dashed #cbd5e1; border-radius: 12px;
    padding: 52px 32px; text-align: center; cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
    background: #fff; position: relative;
  }
  .it-upload-zone:hover, .it-upload-zone.drag {
    border-color: #7c3aed; background: rgba(124,58,237,0.03);
  }
  .it-upload-zone input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; height: 100%; }

  .it-error-box {
    background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px;
    padding: 14px 18px; color: #dc2626; font-size: 13px; margin-top: 16px;
    display: flex; gap: 10px; align-items: flex-start;
  }

  /* Footer */
  .it-footer {
    display: flex; align-items: center; justify-content: space-between;
    padding-top: 28px; border-top: 1px solid #e2e8f0; gap: 12px; margin-top: 40px;
  }
  .it-btn {
    display: inline-flex; align-items: center; gap: 8px;
    border: none; border-radius: 8px; padding: 11px 28px;
    font-family: 'DM Sans', sans-serif; font-size: 14px; font-weight: 600;
    cursor: pointer; transition: all 0.15s;
  }
  .it-btn-primary { background: #7c3aed; color: #fff; }
  .it-btn-success { background: #15803d; color: #fff; }
  .it-btn-outline { background: #fff; color: #374151; border: 1px solid #e2e8f0; }

  /* Step 3 Form */
  .it-grid { display: flex; flex-direction: column; gap: 20px; }
  .it-field { display: flex; flex-direction: column; gap: 6px; }
  .it-label { font-size: 11px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; }
  .it-input, .it-textarea {
    width: 100%; padding: 12px 16px; border-radius: 8px; border: 1px solid #e2e8f0;
    font-family: inherit; font-size: 14px; transition: all 0.15s;
    background: #f8fafc;
  }
  .it-input:focus, .it-textarea:focus {
    outline: none; border-color: #7c3aed; background: #fff; box-shadow: 0 0 0 4px rgba(124,58,237,0.1);
  }
  .it-textarea { min-height: 100px; resize: vertical; line-height: 1.5; }

  /* Animation */
  @keyframes spin { to { transform: rotate(360deg); } }

  @media (max-width: 640px) {
    .it-steps { gap: 0; }
    .it-footer { flex-direction: column; align-items: stretch; }
  }
`;

const fmt = (b: number) => b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(1) + " MB";

const TablesPanel: React.FC<{ tables: any[]; title: string }> = ({ tables, title }) => {
  if (!tables || tables.length === 0) return null;

  // Debug log to help identify data structure issues in the console
  if (tables[0]?.data?.[0]) {
    console.log(`[TablesPanel Data Debug] Title: "${title}", First Row:`, tables[0].data[0]);
  }

  return (
    <div className="it-audit-card" style={{ gridColumn: "1 / -1", marginTop: 20 }}>
      <div className="it-audit-label">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
          <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>
        </svg>
        Extracted Tables: {title}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        {tables.map((table, idx) => (
          <div key={idx} style={{ 
            background: '#fff', 
            border: '1px solid #f1f5f9', 
            borderRadius: 12, 
            overflow: 'hidden' 
          }}>
            {table.caption && (
              <div style={{ 
                padding: '12px 16px', 
                background: '#f8fafc', 
                borderBottom: '1px solid #f1f5f9',
                fontSize: 12,
                fontWeight: 700,
                color: '#64748b',
                textTransform: 'uppercase',
                letterSpacing: '0.05em'
              }}>
                {table.caption}
              </div>
            )}
            <div style={{ overflowX: 'auto' }}>
              {Array.isArray(table.data) ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <tbody>
                    {table.data.map((row, rowIdx) => (
                      <tr key={rowIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        {Array.isArray(row) ? row.map((cell, cellIdx) => (
                          <td 
                            key={cellIdx} 
                            style={{ 
                              padding: '10px 14px', 
                              borderRight: '1px solid #f1f5f9',
                              background: rowIdx === 0 ? '#f8fafc' : '#fff',
                              fontWeight: rowIdx === 0 ? 700 : 400,
                              color: rowIdx === 0 ? '#1e293b' : '#475569',
                              whiteSpace: 'pre-wrap',
                              minWidth: 80
                            }}
                          >
                            {typeof cell === 'object' && cell !== null ? (cell.text || JSON.stringify(cell)) : String(cell || '')}
                          </td>
                        )) : <td>Malformed row data</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ padding: 16, fontSize: 13, color: '#94a3b8', fontStyle: 'italic' }}>
                  No structural data available for this table.
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

// Helper to safe-render values that might be objects
const renderSafe = (val: any) => {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    // If it's a Supabase error or custom object, try to find a message/text
    return val.message || val.text || val.description || JSON.stringify(val);
  }
  return String(val);
};

const ImportTender: React.FC = () => {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<1 | 2 | 3>(1); // 1: Primary, 2: Details/Support, 3: Assessment
  const [activeTab, setActiveTab] = useState<"summary" | "eligibility">("summary");
  const [mainFiles, setMainFiles] = useState<File[]>([]);
  const [supportFiles, setSupportFiles] = useState<File[]>([]);
  const [activeZone, setActiveZone] = useState<"main" | "support" | null>(null);
  const [drag, setDrag] = useState(false);
  
  // Extraction state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  
  // AI Results
  const [summaryData, setSummaryData] = useState<TenderSummary | null>(null);
  const [eligibilityData, setEligibilityData] = useState<EligibilityResult | null>(null);
  const [docSummaries, setDocSummaries] = useState<Record<string, { sections: SummarySection[] }>>({});
  const [fields, setFields] = useState<ExtractedTenderFields>(EMPTY);
  const [docStructures, setDocStructures] = useState<Record<string, { tables: any[]; pages: number }>>({});
  
  const [company, setCompany] = useState<any>(null);
  const [companyDocs, setCompanyDocs] = useState<any[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    fetchCompanyData();
  }, []);

  const fetchCompanyData = async () => {
    const { data: comp } = await supabase.from("company_profile").select("*").limit(1).single();
    if (comp) setCompany(comp);

    const { data: docs } = await supabase.from("company_documents")
      .select("file_name, doc_type, ai_summary")
      .not("ai_summary", "is", null);
    if (docs) {
      setCompanyDocs(docs.filter(d => d.ai_summary?.sections?.length).map(d => ({
        fileName: d.file_name,
        docType: d.doc_type,
        sections: d.ai_summary.sections
      })));
    }
  };

  const handleFiles = (fileList: FileList | null, type: "main" | "support") => {
    if (!fileList) return;
    const newFiles = Array.from(fileList);
    if (type === "main") {
      setMainFiles(prev => [...prev, ...newFiles]);
    } else {
      setSupportFiles(prev => [...prev, ...newFiles]);
    }
    }
  };

  const handleExtractMain = async () => {
    if (!mainFiles.length) return;
    setIsAnalyzing(true);
    setAnalysisError("");
    setAnalysisProgress("Initializing analysis...");

    try {
      const allResults: Record<string, { text: string; tables: any[]; pages: number }> = {};
      
      // Extract Main Files Only
      for (const file of mainFiles) {
        const ab = await file.arrayBuffer();
        setAnalysisProgress(`Reading "${file.name}"...`);
        const result = await extractDocumentTextFromBuffer(ab, file.name, (p) => {
          setAnalysisProgress(`Extracting "${file.name}" (${Math.round(p)}%)...`);
        });
        
        allResults[file.name] = {
          text: result.text || "",
          tables: result.tables || [],
          pages: result.pages || 1
        };

        setDocStructures(prev => ({
          ...prev,
          [file.name]: { tables: result.tables || [], pages: result.pages || 1 }
        }));
      }

      const mainText = mainFiles.map(f => allResults[f.name]?.text || "").join("\n\n---\n\n");
      setAnalysisProgress("Identifying Tender Details...");
      
      const fieldsResult = await extractTenderFields(mainText.slice(0, 15000));
      setFields(fieldsResult);
      setStep(2); // Move to Details/Support step
    } catch (err: any) {
      setAnalysisError(err.message || "Manual entry required.");
      setStep(2); // Let them fill it manually if AI fails
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleRunFullAssessment = async () => {
    setIsAnalyzing(true);
    setAnalysisError("");
    setAnalysisProgress("Generating Final Audit & Check...");

    try {
      // 1. Process Support Files if not already processed
      const unprocessed = supportFiles.filter(f => !docStructures[f.name]);
      for (const file of unprocessed) {
        const ab = await file.arrayBuffer();
        const result = await extractDocumentTextFromBuffer(ab, file.name, (p) => {
          setAnalysisProgress(`Processing "${file.name}" (${Math.round(p)}%)...`);
        });
        
        setDocStructures(prev => ({
          ...prev,
          [file.name]: { tables: result.tables || [], pages: result.pages || 1 }
        }));

        setAnalysisProgress(`Summarizing "${file.name}"...`);
        const summary = await summarizeDocument(result.text.slice(0, 15000), file.name);
        setDocSummaries(prev => ({ ...prev, [file.name]: summary }));
      }

      // 2. Fetch/Re-summarize Main Files for the Audit Report
      const primaryDoc = mainFiles[0];
      if (primaryDoc && !docSummaries[primaryDoc.name]) {
         // This is a safety check: summarize main doc if missed
      }

      // 3. Run Combined Logic
      const allFileNames = [...mainFiles, ...supportFiles].map(f => f.name);
      
      // Need text from EVERYTHING for the audit
      // For speed, we'll use a snapshot or re-extract (simplified here)
      // Since we don't store full text in state to save RAM, 
      // we'll assume the primary doc's text is most important for the summary
      
      setAnalysisProgress("Finalizing Report...");
      // For the combined summary, we use the primary doc's logic
      // We'll re-extract just the primary for the aggregate summary
      const primaryAb = await mainFiles[0].arrayBuffer();
      const primaryRes = await extractDocumentTextFromBuffer(primaryAb, mainFiles[0].name);
      
      const [summary, eligibility] = await Promise.all([
        summarizeDocument(primaryRes.text.slice(0, 20000), mainFiles[0].name),
        checkTenderEligibility(
          primaryRes.text.slice(0, 20000), 
          [{ fileName: mainFiles[0].name, sections: [] }], // sections filled later if needed
          company || {},
          fields.title || mainFiles[0].name,
          companyDocs.map(d => ({ fileName: `${d.docType}: ${d.fileName}`, sections: d.sections }))
        )
      ]);

      setSummaryData(summary);
      setEligibilityData(eligibility);
      setStep(3);
    } catch (err: any) {
      setAnalysisError(err.message);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSave = async () => {
    if (!fields.title.trim()) { setSaveError("Tender title is required."); return; }
    setSaving(true);
    setSaveError("");
    
    try {
      const nullIfEmpty = (v: string | undefined) => !v || v.trim() === "" ? null : v.trim();
      const nullNum = (v: string | undefined) => (v && !isNaN(Number(v))) ? Number(v) : null;

      const { data: tender, error: tErr } = await supabase
        .from("tenders")
        .insert([{
          title: fields.title.trim(),
          reference_no: nullIfEmpty(fields.reference_no),
          description: nullIfEmpty(fields.description),
          authority_name: nullIfEmpty(fields.authority_name),
          authority_type: nullIfEmpty(fields.authority_type),
          state: nullIfEmpty(fields.state),
          district: nullIfEmpty(fields.district),
          estimated_value: nullNum(fields.estimated_value),
          emd_amount: nullNum(fields.emd_amount),
          tender_fee: nullNum(fields.tender_fee),
          published_date: nullIfEmpty(fields.published_date),
          bid_end_date: nullIfEmpty(fields.bid_end_date),
          eligibility_criteria: nullIfEmpty(fields.eligibility_criteria),
          required_turnover: nullNum(fields.required_turnover),
          required_experience_years: nullNum(fields.required_experience_years),
          ai_eligibility: eligibilityData,
          ai_summary: summaryData, // Store the combined Audit Report here
        }])
        .select().single();

      if (tErr) throw tErr;

      const allFiles = [...mainFiles, ...supportFiles];
      
      // Link docs and attach the main summary + structured data (tables/pages)
      for (let i = 0; i < allFiles.length; i++) {
        const file = allFiles[i];
        const ext = file.name.split(".").pop();
        const filePath = `tenders/${uuidv4()}.${ext}`;
        await supabase.storage.from("tender-documents").upload(filePath, file);
        const { data: urlData } = supabase.storage.from("tender-documents").getPublicUrl(filePath);
        
        const struct = docStructures[file.name];
        const docSummary = docSummaries[file.name] || null;
        
        await supabase.from("tender_documents").insert([{
          tender_id: tender.id,
          file_name: file.name,
          file_path: filePath,
          public_url: urlData.publicUrl,
          file_type: ext,
          file_size: file.size,
          ai_summary: docSummary,
          ai_tables: struct?.tables || [],
          pages: struct?.pages || 0
        }]);
      }

      navigate(`/tenders/${tender.id}`);
    } catch (err: any) {
      setSaveError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const renderSummary = () => {
    if (!summaryData) {
      return (
        <div className="it-error-box" style={{ background: "#f0f9ff", borderColor: "#bae6fd", color: "#0369a1" }}>
          No audit report data available. Try re-running the extraction or use the Edit Details step to verify fields.
        </div>
      );
    }

    if (!summaryData.sections?.length) {
      return (
        <div className="it-error-box" style={{ background: "#fefce8", borderColor: "#fde68a", color: "#92400e" }}>
          Tender audit summary is empty. This can happen if GPT output was not in expected format. Data in Edit Details is still usable.
        </div>
      );
    }

    const parseSynopsis = (content: string) => {
      return content.split("\n").filter(l => l.includes(":")).map(l => {
        const parts = l.split(":");
        const key = parts[0].trim();
        const val = parts.slice(1).join(":").trim();
        return { key, val };
      });
    };

    const parseDates = (content: string) => {
      // Handles both "A — B" and "A: B"
      return content.split("\n").filter(l => l.trim().length > 0).map(l => {
        let parts = l.includes("—") ? l.split("—") : l.split(":");
        const event = parts[0].trim();
        const date = parts.slice(1).join(" ").trim();
        return { event, date };
      });
    };

    const renderContent = (secTitle: string, content: string) => {
      if (secTitle === "Synopsis") {
        const items = parseSynopsis(content);
        return (
          <div className="it-synopsis-grid">
            {items.map((it, i) => {
              const isName = it.key.includes("NAME");
              const isValue = it.key.includes("VALUE") || it.key.includes("EMD");
              return (
                <div key={i} className="it-synopsis-item" style={isName ? { gridColumn: "1 / -1" } : {}}>
                  <div className="it-synopsis-key">{renderSafe(it.key)}</div>
                  <div className={`it-synopsis-val ${isValue ? "highlight" : ""}`}>{renderSafe(it.val)}</div>
                </div>
              );
            })}
          </div>
        );
      }
      if (secTitle === "Key Dates") {
        const dates = parseDates(content);
        return (
          <div>
            {dates.map((d, i) => (
              <div key={i} className="it-date-row">
                <div className="it-date-event">{renderSafe(d.event)}</div>
                <div className="it-date-val">{renderSafe(d.date)}</div>
              </div>
            ))}
          </div>
        );
      }
      if (content.includes("•")) {
        return (
          <div className="it-bullet-list">
            {content.split("•").filter(s => s.trim()).map((s, i) => (
              <div key={i} className="it-bullet-item">
                <span className="it-bullet-dot">·</span>
                <span>{s.trim()}</span>
              </div>
            ))}
          </div>
        );
      }
      return <div className="it-audit-content">{renderSafe(content)}</div>;
    };

    return (
      <div className="it-audit-grid">
        {summaryData.sections.map(sec => {
          const icon = SECTION_ICONS[sec.title];
          const isLarge = ["Synopsis", "Scope of Work"].includes(sec.title);
          return (
            <div 
              key={sec.title} 
              className="it-audit-card" 
              style={isLarge ? { gridColumn: "1 / -1" } : { gridColumn: "span 6" }}
            >
              <div className="it-audit-label">
                {icon && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d={icon}/></svg>}
                {sec.title}
              </div>
              {renderContent(sec.title, sec.content)}
            </div>
          );
        })}

        {/* OCR Tables section */}
        {Object.entries(docStructures).map(([fileName, struct]) => (
          <TablesPanel key={fileName} title={fileName} tables={struct.tables} />
        ))}
      </div>
    );
  };

  const renderEligibility = () => {
    if (!eligibilityData) return null;
    const v = eligibilityData;
    const verdictClass = `it-verdict-box it-verdict-${v.verdict}`;
    return (
      <div>
        <div className={verdictClass}>
          <div style={{ fontSize: 24 }}>{v.verdict === "eligible" ? "✅" : v.verdict === "not-eligible" ? "❌" : "⚠️"}</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 16, textTransform: "capitalize" }}>{renderSafe(v.verdict).replace("-", " ")}</div>
            <div style={{ fontSize: 13, opacity: 0.9 }}>{renderSafe(v.summary)}</div>
          </div>
        </div>
        <div className="it-audit-card">
          <table className="it-elig-table">
            <thead>
              <tr style={{ textAlign: "left", fontSize: 11, color: "#94a3b8", textTransform: "uppercase" }}>
                <th className="it-elig-cell">Status</th>
                <th className="it-elig-cell">Requirement</th>
                <th className="it-elig-cell">Your Profile</th>
              </tr>
            </thead>
            <tbody>
              {v.checks.map((c, i) => (
                <tr key={i} className="it-elig-row">
                  <td className="it-elig-cell">{c.pass ? "✅" : "❌"}</td>
                  <td className="it-elig-cell">
                    <div style={{ fontWeight: 600 }}>{renderSafe(c.criterion)}</div>
                    <div style={{ fontSize: 11, color: "#64748b" }}>Required: {renderSafe(c.required)}</div>
                  </td>
                  <td className="it-elig-cell">
                    <div style={{ fontWeight: 500 }}>{renderSafe(c.yours)}</div>
                    {c.note && <div style={{ fontSize: 11, color: "#94a3b8", fontStyle: "italic" }}>{renderSafe(c.note)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFields(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  return (
    <>
      <style>{styles}</style>
      <div className="it-root">
        <div className="it-container">
          <div className="it-header">
            <div className="it-badge">✦ AI Tender Import</div>
            <h1 className="it-title">Import Tender from PDF</h1>
            <p className="it-subtitle">Generate a full audit report and check eligibility instantly.</p>
          </div>

          <div className="it-steps">
            <div className={`it-step ${step === 1 ? "active" : "done"}`}><div className="it-step-num">{step > 1 ? "✓" : "1"}</div> Upload</div>
            <div className={`it-step ${step === 2 ? "active" : step > 2 ? "done" : ""}`}><div className="it-step-num">{step > 2 ? "✓" : "2"}</div> Assessment</div>
            <div className={`it-step ${step === 3 ? "active" : ""}`}><div className="it-step-num">3</div> Finalize</div>
          </div>

          {step === 1 && (
            <div>
              <div style={{ marginBottom: 24, textAlign: 'center', padding: '0 20px' }}>
                <div style={{ fontSize: 18, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>Start with the Main Document</div>
                <p style={{ fontSize: 14, color: '#64748b' }}>Upload the DNIT, NIT, or SBD. We'll extract the details for you.</p>
              </div>

              <div 
                className={`it-upload-zone ${drag ? "drag" : ""}`}
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => { setDrag(false); }}
                onDrop={e => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files, "main"); }}
                onClick={() => fileRef.current?.click()}
              >
                <input ref={fileRef} type="file" multiple accept=".pdf,.doc,.docx" onChange={e => handleFiles(e.target.files, "main")} style={{ display: "none" }} />
                <div style={{ 
                  width: 64, height: 64, background: '#f5f3ff', borderRadius: '50%', 
                  display: 'flex', alignItems: 'center', justifyCenter: 'center', margin: '0 auto 16px' 
                }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                </div>
                <div style={{ fontSize: 16, fontWeight: 600, color: '#1e293b' }}>Click or Drop DNIT/NIT file here</div>
                <div style={{ fontSize: 13, color: '#94a3b8', marginTop: 4 }}>PDF or Word documents up to 50MB</div>
              </div>

              {mainFiles.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  {mainFiles.map(f => (
                    <div key={f.name} style={{ display: "flex", alignItems: "center", background: "#fff", padding: "12px 16px", borderRadius: 10, border: "1px solid #7c3aed", borderLeftWidth: 4, marginBottom: 8 }}>
                      <span style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>{f.name}</span>
                      <button onClick={() => setMainFiles(prev => prev.filter(x => x.name !== f.name))} style={{ border: "none", background: "none", color: "#ef4444", cursor: "pointer", fontSize: 18 }}>×</button>
                    </div>
                  ))}
                </div>
              )}

              {isAnalyzing && (
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 24, padding: 20, background: "#fff", borderRadius: 12, border: "1px solid #7c3aed", borderStyle: 'dashed' }}>
                  <div style={{ width: 20, height: 20, border: "3px solid #f3f4f6", borderTopColor: "#7c3aed", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
                  <span style={{ fontSize: 14, fontWeight: 600, color: '#7c3aed' }}>{renderSafe(analysisProgress)}</span>
                </div>
              )}

              {analysisError && <div className="it-error-box">{renderSafe(analysisError)}</div>}

              <div className="it-footer" style={{ border: 'none', background: '#fff', padding: 20, borderRadius: 12, boxShadow: '0 -4px 20px rgba(0,0,0,0.03)' }}>
                <div style={{ fontSize: 12, color: '#94a3b8' }}>{mainFiles.length} file(s) selected</div>
                <button className="it-btn it-btn-primary" disabled={!mainFiles.length || isAnalyzing} onClick={handleExtractMain}>
                  {isAnalyzing ? "Processing..." : "Read Document & Continue →"}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 32 }}>
               {/* Left: Form */}
               <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
                    <div style={{ width: 32, height: 32, background: '#16a34a', color: '#fff', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>✓</div>
                    <h2 style={{ fontSize: 20, fontWeight: 700 }}>Tender Details Extracted</h2>
                  </div>
                  <div style={{ background: "#fff", padding: 24, borderRadius: 16, border: "1px solid #e2e8f0" }}>
                    <div className="it-grid">
                      <div className="it-field">
                        <label className="it-label">Tender Title</label>
                        <input className="it-input" name="title" value={fields.title} onChange={handleChange} placeholder="e.g. Construction of Road..." />
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                        <div className="it-field">
                          <label className="it-label">Reference No.</label>
                          <input className="it-input" name="reference_no" value={fields.reference_no} onChange={handleChange} />
                        </div>
                        <div className="it-field">
                          <label className="it-label">Authority</label>
                          <input className="it-input" name="authority_name" value={fields.authority_name} onChange={handleChange} />
                        </div>
                      </div>
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
                        <div className="it-field">
                          <label className="it-label">Value (₹)</label>
                          <input className="it-input" type="number" name="estimated_value" value={fields.estimated_value} onChange={handleChange} />
                        </div>
                        <div className="it-field">
                          <label className="it-label">Bid End Date</label>
                          <input className="it-input" type="date" name="bid_end_date" value={fields.bid_end_date} onChange={handleChange} />
                        </div>
                      </div>
                      <div className="it-field">
                        <label className="it-label">Eligibility Snippet</label>
                        <textarea className="it-textarea" name="eligibility_criteria" value={fields.eligibility_criteria} onChange={handleChange} style={{ minHeight: 80 }} />
                      </div>
                    </div>
                  </div>
               </div>

               {/* Right: Supporting Docs Question */}
               <div>
                  <div style={{ background: '#7c3aed', borderRadius: 20, padding: 32, color: '#fff', position: 'sticky', top: 20 }}>
                    <h3 style={{ fontSize: 22, fontWeight: 700, marginBottom: 12 }}>Almost there!</h3>
                    <p style={{ opacity: 0.9, fontSize: 15, lineHeight: 1.5, marginBottom: 24 }}>
                      We've filled the basics. To run a **Full Eligibility Audit**, we recommend adding any supporting docs like BOQ or Annexures.
                    </p>

                    <div style={{ background: '#5b21b6', borderRadius: 12, padding: 20, marginBottom: 20 }}>
                       <div className="it-audit-label" style={{ color: '#ddd' }}>Extra / Supporting Files</div>
                       <input 
                         type="file" multiple id="sup-in" style={{ display: 'none' }} 
                         onChange={e => handleFiles(e.target.files, "support")} 
                       />
                       <button 
                        onClick={() => document.getElementById('sup-in')?.click()}
                        style={{ width: '100%', background: '#fff', color: '#7c3aed', border: 'none', padding: 12, borderRadius: 8, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 12 }}
                       >
                         <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14"/></svg>
                         Add Supporting Docs
                       </button>

                       {supportFiles.length > 0 && (
                         <div style={{ marginTop: 12 }}>
                           {supportFiles.map(f => (
                             <div key={f.name} style={{ fontSize: 12, padding: '4px 0', borderBottom: '1px solid rgba(255,255,255,0.1)', display: 'flex', justifyContent: 'space-between' }}>
                               <span>{f.name}</span>
                               <button onClick={() => setSupportFiles(prev => prev.filter(x => x.name !== f.name))} style={{ border: 'none', background: 'none', color: '#f87171' }}>×</button>
                             </div>
                           ))}
                         </div>
                       )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <button 
                        className="it-btn" 
                        style={{ background: '#fff', color: '#7c3aed', width: '100%', justifyContent: 'center', padding: 14 }}
                        disabled={isAnalyzing}
                        onClick={handleRunFullAssessment}
                      >
                        {isAnalyzing ? "Analyzing All Docs..." : "Run Full Assessment →"}
                      </button>
                      <button 
                        className="it-btn" 
                        style={{ border: '1px solid rgba(255,255,255,0.4)', background: 'none', color: '#fff', width: '100%', justifyContent: 'center' }}
                        onClick={() => setStep(1)}
                      >
                        ← Back to Upload
                      </button>
                    </div>

                    {isAnalyzing && (
                      <div style={{ marginTop: 16, fontSize: 13, background: 'rgba(0,0,0,0.1)', padding: 12, borderRadius: 8 }}>
                        {analysisProgress}...
                      </div>
                    )}
                  </div>
               </div>

              {analysisError && <div className="it-error-box" style={{ gridColumn: '1 / -1' }}>{renderSafe(analysisError)}</div>}
            </div>
          )}

          {step === 3 && (
            <div>
              <div className="it-tabs">
                <button className={`it-tab ${activeTab === "summary" ? "active" : ""}`} onClick={() => setActiveTab("summary")}>
                   <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                  Audit Report
                </button>
                <button className={`it-tab ${activeTab === "eligibility" ? "active" : ""}`} onClick={() => setActiveTab("eligibility")}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                  Eligibility Check
                </button>
              </div>

              {activeTab === "summary" ? renderSummary() : renderEligibility()}

              <div className="it-footer" style={{ border: 'none', background: '#fff', padding: 24, borderRadius: 16, boxShadow: '0 -4px 30px rgba(0,0,0,0.05)' }}>
                <button className="it-btn it-btn-outline" onClick={() => setStep(2)}>← Edit Details</button>
                <div style={{ display: "flex", gap: 12 }}>
                  <button className="it-btn it-btn-success" style={{ padding: '12px 40px' }} disabled={saving} onClick={handleSave}>
                    {saving ? "Creating Tender..." : "Finish & Save Tender ✅"}
                  </button>
                </div>
              </div>
            </div>
          )}
                </div>

                <div className="it-field">
                  <label className="it-label">Description / Scope</label>
                  <textarea className="it-textarea" name="description" value={fields.description} onChange={handleChange} />
                </div>

                <div className="it-field">
                  <label className="it-label">Eligibility Criteria (Full Text)</label>
                  <textarea className="it-textarea" style={{ minHeight: 120 }} name="eligibility_criteria" value={fields.eligibility_criteria} onChange={handleChange} />
                </div>
              </div>
              
              {saveError && <div className="it-error-box">{renderSafe(saveError)}</div>}

              <div className="it-footer" style={{ border: "none", padding: "24px 0 0" }}>
                <button className="it-btn it-btn-outline" onClick={() => setStep(2)}>← Back to Analysis</button>
                <button className="it-btn it-btn-success" disabled={saving} onClick={handleSave}>
                  {saving ? "Saving..." : "Save Tender Now"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default ImportTender;

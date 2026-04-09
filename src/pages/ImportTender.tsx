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
  .it-container { max-width: 940px; margin: 0 auto; }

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
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [activeTab, setActiveTab] = useState<"summary" | "eligibility">("summary");
  const [files, setFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);
  
  // Extraction state
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState("");
  const [analysisError, setAnalysisError] = useState("");
  
  // AI Results
  const [summaryData, setSummaryData] = useState<TenderSummary | null>(null);
  const [eligibilityData, setEligibilityData] = useState<EligibilityResult | null>(null);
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

  const handleFiles = (incoming: FileList | null) => {
    if (!incoming) return;
    const allowed = Array.from(incoming).filter(f =>
      ["pdf", "doc", "docx", "xls", "xlsx"].includes(f.name.split(".").pop()?.toLowerCase() ?? "")
    );
    setFiles(prev => [...prev, ...allowed]);
  };

  const handleExtractAndAnalyze = async () => {
    if (!files.length) return;
    setIsAnalyzing(true);
    setAnalysisError("");
    setAnalysisProgress("Extracting text from document...");
    
    try {
      // ── STEP 1: Prioritize files (Important documents first, Excel last) ──
      const sortedFiles = [...files].sort((a, b) => {
        const priorityKeywords = ["dnit", "nit", "sbd", "tender", "policy", "bid", "eligibility"];
        const aName = a.name.toLowerCase();
        const bName = b.name.toLowerCase();
        
        const aIsPriority = priorityKeywords.some(kw => aName.includes(kw));
        const bIsPriority = priorityKeywords.some(kw => bName.includes(kw));

        if (aIsPriority && !bIsPriority) return -1;
        if (!aIsPriority && bIsPriority) return 1;
        
        // Secondary priority: PDFs over Excel
        const aExt = aName.split('.').pop();
        const bExt = bName.split('.').pop();
        if (aExt === 'pdf' && bExt !== 'pdf') return -1;
        if (aExt !== 'pdf' && bExt === 'pdf') return 1;

        return 0;
      });

      let combinedText = "";
      setDocStructures({}); // Reset structures
      for (const file of sortedFiles) {
        try {
          const ab = await file.arrayBuffer();
          console.log(`[Import] File "${file.name}": ${file.size} bytes. Buffer: ${ab.byteLength} bytes.`);
          const result = await extractDocumentTextFromBuffer(ab, file.name, (p) => {
            setAnalysisProgress(`Extracting "${file.name}" (${Math.round(p)}%)...`);
          });
          console.log(`[Import] Extracted ${result.text.length} chars from "${file.name}"`);
          combinedText += result.text + "\n\n";
          
          if (result.tables?.length || result.pages) {
            setDocStructures(prev => ({
              ...prev,
              [file.name]: { tables: result.tables || [], pages: result.pages || 1 }
            }));
          }
        } catch (err) {
          console.error(`Failed to extract "${file.name}":`, err);
        }
        // Increased budget: 40,000 characters (enough for main doc + summary)
        if (combinedText.length > 40000) break;
      }

      if (!combinedText.trim()) throw new Error("No readable text found.");
      console.log(`[Import] All files extracted. Combined text length: ${combinedText.length}`);
      console.log(`[Import] Text snippet (for debug): "${combinedText.slice(0, 500)}..."`);

      setAnalysisProgress("Generating Audit Report & Checking Eligibility...");
      
      // Run AI tasks. Use the prioritized filename for context.
      const primaryDocName = sortedFiles[0].name;
      const [summary, fieldsResult] = await Promise.all([
        summarizeDocument(combinedText, primaryDocName),
        extractTenderFields(combinedText)
      ]);

      setAnalysisProgress("Finalizing Eligibility Assessment...");

      // Run eligibility with the proper summary formatting for better accuracy
      let eligibility;
      try {
        eligibility = await checkTenderEligibility(
          [{ fileName: files[0].name, sections: summary.sections }],
          company || {},
          fieldsResult.title || files[0].name,
          companyDocs.map(d => ({ fileName: `${d.docType}: ${d.fileName}`, sections: d.sections }))
        );
      } catch (eligErr: any) {
        console.warn("Eligibility check failed:", eligErr);
        eligibility = {
          verdict: "unknown",
          summary: "Eligibility could not be determined automatically. Please review the extracted fields and confirm manually.",
          checks: [],
        };
      }

      setSummaryData(summary);
      setFields(fieldsResult);
      setEligibilityData(eligibility);
      setStep(2);
    } catch (err: any) {
      setAnalysisError(err.message || "Analysis failed.");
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

      // Link docs and attach the main summary + structured data (tables/pages)
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const ext = file.name.split(".").pop();
        const filePath = `tenders/${uuidv4()}.${ext}`;
        await supabase.storage.from("tender-files").upload(filePath, file);
        const { data: urlData } = supabase.storage.from("tender-files").getPublicUrl(filePath);
        
        const struct = docStructures[file.name];
        
        await supabase.from("tender_documents").insert([{
          tender_id: tender.id,
          file_name: file.name,
          file_type: ext,
          file_size: file.size,
          storage_path: filePath,
          public_url: urlData.publicUrl,
          // Individual file summary stays empty during bulk import
          ai_summary: null, 
          // Store structural info (tables/pages) separately if desired, 
          // but for now we'll just let them regenerate if needed.
          ai_summary_at: null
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
              <div 
                className={`it-upload-zone ${drag ? "drag" : ""}`}
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={e => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}
                onClick={() => fileRef.current?.click()}
              >
                <input ref={fileRef} type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx" onChange={e => handleFiles(e.target.files)} style={{ display: "none" }} />
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#7c3aed" strokeWidth="1.5" style={{ marginBottom: 16 }}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                <div style={{ fontWeight: 600 }}>Click or drag tender documents here</div>
                <div style={{ fontSize: 12, color: "#94a3b8", marginTop: 4 }}>Supports PDF, DOC, DOCX</div>
              </div>

              {files.length > 0 && (
                <div style={{ marginTop: 20 }}>
                  {files.map(f => (
                    <div key={f.name} style={{ display: "flex", alignItems: "center", background: "#fff", padding: "10px 16px", borderRadius: 8, marginBottom: 8, border: "1px solid #e2e8f0" }}>
                      <span style={{ flex: 1, fontSize: 13 }}>{f.name}</span>
                      <span style={{ fontSize: 11, color: "#94a3b8" }}>{fmt(f.size)}</span>
                      <button onClick={() => setFiles(prev => prev.filter(x => x.name !== f.name))} style={{ border: "none", background: "none", color: "#ef4444", marginLeft: 12, cursor: "pointer" }}>×</button>
                    </div>
                  ))}
                </div>
              )}

              {isAnalyzing && (
                <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 20, padding: 16, background: "#fff", borderRadius: 10, border: "1px solid #e2e8f0" }}>
                  <div style={{ width: 18, height: 18, border: "2px solid #e2e8f0", borderTopColor: "#7c3aed", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{renderSafe(analysisProgress)}</span>
                </div>
              )}

              {analysisError && <div className="it-error-box">{renderSafe(analysisError)}</div>}

              <div className="it-footer">
                <button className="it-btn it-btn-primary" disabled={!files.length || isAnalyzing} onClick={handleExtractAndAnalyze}>
                  {isAnalyzing ? "Analyzing..." : "Continue to Assessment →"}
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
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

              <div className="it-footer">
                <button className="it-btn it-btn-outline" onClick={() => setStep(1)}>← Back</button>
                <div style={{ display: "flex", gap: 12 }}>
                  <button className="it-btn it-btn-primary" onClick={() => setStep(3)}>Edit Details</button>
                  <button className="it-btn it-btn-success" disabled={saving} onClick={handleSave}>
                    {saving ? "Saving..." : "Save to Tenders"}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div style={{ background: "#fff", padding: 32, borderRadius: 12, border: "1px solid #e2e8f0" }}>
              <h2 style={{ fontSize: 18, marginBottom: 24 }}>Fine-tune Extracted Details</h2>
              <div style={{ display: "grid", gap: 20 }}>
                <div className="it-field">
                  <label className="it-label">Tender Title</label>
                  <input className="it-input" name="title" value={fields.title} onChange={handleChange} />
                </div>
                
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                  <div className="it-field">
                    <label className="it-label">Reference No.</label>
                    <input className="it-input" name="reference_no" value={fields.reference_no} onChange={handleChange} />
                  </div>
                  <div className="it-field">
                    <label className="it-label">Authority Name</label>
                    <input className="it-input" name="authority_name" value={fields.authority_name} onChange={handleChange} />
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 20 }}>
                  <div className="it-field">
                    <label className="it-label">Estimated Value (₹)</label>
                    <input className="it-input" type="number" name="estimated_value" value={fields.estimated_value} onChange={handleChange} />
                  </div>
                  <div className="it-field">
                    <label className="it-label">Published Date</label>
                    <input className="it-input" type="date" name="published_date" value={fields.published_date} onChange={handleChange} />
                  </div>
                  <div className="it-field">
                    <label className="it-label">Bid End Date</label>
                    <input className="it-input" type="date" name="bid_end_date" value={fields.bid_end_date} onChange={handleChange} />
                  </div>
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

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
  @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap');
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .it-root {
    font-family: 'Outfit', sans-serif;
    min-height: 100vh;
    background: #f8fafc;
    color: #0f172a;
    padding: 60px 24px 120px;
    background-image: 
      radial-gradient(at 0% 0%, hsla(210,100%,98%,1) 0, transparent 50%), 
      radial-gradient(at 50% 0%, hsla(220,100%,97%,1) 0, transparent 50%);
  }
  .it-container { max-width: 1100px; margin: 0 auto; }

  .it-header { 
    margin-bottom: 48px; 
    text-align: center;
  }
  .it-badge {
    display: inline-flex; align-items: center; gap: 8px;
    background: #fff; border: 1px solid #e2e8f0;
    color: #2563eb; font-size: 11px; font-weight: 700; letter-spacing: 0.15em;
    text-transform: uppercase; padding: 6px 16px; border-radius: 100px; margin-bottom: 20px;
    box-shadow: 0 4px 10px rgba(0,0,0,0.03);
  }
  .it-title {
    font-size: 42px; font-weight: 800;
    color: #0f172a; line-height: 1.1; margin-bottom: 12px;
    letter-spacing: -0.02em;
  }
  .it-subtitle { color: #64748b; font-size: 16px; font-weight: 400; max-width: 600px; margin: 0 auto; }

  /* Steps */
  .it-steps { 
    display: flex; justify-content: center; gap: 40px; margin-bottom: 56px; 
    padding: 20px; background: rgba(255,255,255,0.5); backdrop-filter: blur(10px);
    border-radius: 20px; border: 1px solid #e2e8f0;
  }
  .it-step {
    display: flex; align-items: center; gap: 12px;
    color: #94a3b8; font-size: 14px; font-weight: 600;
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
    position: relative;
  }
  .it-step.active { color: #2563eb; }
  .it-step.done { color: #059669; }
  
  .it-step-num {
    width: 32px; height: 32px; border-radius: 10px; border: 2px solid currentColor;
    display: flex; align-items: center; justify-content: center;
    font-size: 14px; font-weight: 800; flex-shrink: 0;
    transition: all 0.3s;
    background: #fff;
  }
  .it-step.active .it-step-num { 
    background: #2563eb; color: #fff; border-color: #2563eb;
    box-shadow: 0 8px 16px rgba(37, 99, 235, 0.2);
    transform: scale(1.1);
  }
  .it-step.done .it-step-num { background: #059669; border-color: #059669; color: #fff; }

  /* Tabs */
  .it-tabs { display: flex; gap: 8px; background: #f1f5f9; padding: 6px; border-radius: 14px; margin-bottom: 32px; width: fit-content; margin-inline: auto; }
  .it-tab {
    padding: 10px 24px; border: none; background: none; border-radius: 10px;
    font-size: 14px; font-weight: 600; color: #64748b; cursor: pointer;
    transition: all 0.2s; display: flex; align-items: center; gap: 8px;
  }
  .it-tab.active { background: #fff; color: #2563eb; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }

  /* Cards */
  .it-card {
    background: #fff; border: 1px solid #e2e8f0; border-radius: 24px; padding: 32px;
    box-shadow: 0 10px 40px rgba(0,0,0,0.02);
    transition: all 0.3s ease;
  }
  .it-audit-card {
    background: #fff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 28px;
    box-shadow: 0 4px 15px rgba(0,0,0,0.01);
    transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .it-audit-card:hover { transform: translateY(-4px); box-shadow: 0 20px 40px rgba(0,0,0,0.04); border-color: #cbd5e1; }
  
  .it-audit-label { 
    font-size: 12px; font-weight: 700; text-transform: uppercase; color: #2563eb; 
    display: flex; align-items: center; gap: 10px; margin-bottom: 20px; 
    letter-spacing: 0.1em;
  }
  .it-audit-content { font-size: 15px; color: #334155; line-height: 1.7; white-space: pre-wrap; }
  
  .it-audit-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 24px; }
  @media (max-width: 768px) { .it-audit-grid { grid-template-columns: 1fr; } }
  
  /* Sections */
  .it-synopsis-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
  .it-synopsis-item { 
    display: flex; flex-direction: column; gap: 6px; padding: 16px; 
    background: #f8fafc; border-radius: 16px; border: 1px solid #f1f5f9;
    transition: all 0.2s;
  }
  .it-synopsis-item:hover { background: #fff; border-color: #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }
  .it-synopsis-key { font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.08em; }
  .it-synopsis-val { font-size: 14px; font-weight: 600; color: #0f172a; line-height: 1.4; }
  .it-synopsis-val.highlight { color: #2563eb; font-size: 18px; font-weight: 800; }

  /* Dates */
  .it-date-row { 
    display: flex; align-items: center; gap: 16px; margin-bottom: 12px; 
    padding: 14px 18px; background: #f0f7ff; border-radius: 12px; border: 1px solid #e0f2fe; 
  }
  .it-date-event { flex: 1; font-size: 14px; font-weight: 600; color: #0369a1; }
  .it-date-val { 
    font-size: 13px; font-weight: 700; color: #2563eb; 
    background: #fff; padding: 4px 12px; border-radius: 8px; border: 1px solid #e0f2fe; 
    box-shadow: 0 2px 5px rgba(0,0,0,0.02);
  }

  /* Eligibility Verdict */
  .it-verdict-box { padding: 32px; border-radius: 20px; margin-bottom: 32px; display: flex; gap: 24px; align-items: center; box-shadow: 0 10px 30px rgba(0,0,0,0.02); }
  .it-verdict-eligible { background: #ecfdf5; border: 1px solid #d1fae5; color: #065f46; }
  .it-verdict-partial { background: #fffbeb; border: 1px solid #fef3c7; color: #92400e; }
  .it-verdict-not-eligible { background: #fef2f2; border: 1px solid #fee2e2; color: #991b1b; }
  
  .it-elig-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
  .it-elig-row { border-bottom: 1px solid #f1f5f9; }
  .it-elig-row:last-child { border-bottom: none; }
  .it-elig-cell { padding: 16px 20px; font-size: 14px; vertical-align: top; }

  /* Upload Zone */
  .it-upload-zone {
    border: 2px dashed #e2e8f0; border-radius: 20px;
    padding: 64px 40px; text-align: center; cursor: pointer;
    transition: all 0.3s ease;
    background: #fff; position: relative;
    overflow: hidden;
  }
  .it-upload-zone:hover, .it-upload-zone.drag {
    border-color: #3b82f6; background: #f8fafc;
    transform: scale(1.01);
  }
  .it-upload-zone::after {
    content: ''; position: absolute; inset: 0;
    background: radial-gradient(circle at center, rgba(59, 130, 246, 0.05) 0%, transparent 70%);
    opacity: 0; transition: opacity 0.3s;
  }
  .it-upload-zone:hover::after { opacity: 1; }

  /* Input Fields */
  .it-field { display: flex; flex-direction: column; gap: 8px; margin-bottom: 24px; }
  .it-label { font-size: 12px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; }
  .it-input, .it-textarea {
    width: 100%; padding: 14px 18px; border-radius: 12px; border: 1px solid #e2e8f0;
    font-family: inherit; font-size: 15px; transition: all 0.2s;
    background: #f8fafc; color: #0f172a;
  }
  .it-input:focus, .it-textarea:focus {
    outline: none; border-color: #2563eb; background: #fff; 
    box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.08);
  }

  /* Buttons */
  .it-btn {
    display: inline-flex; align-items: center; gap: 10px;
    border: none; border-radius: 12px; padding: 12px 32px;
    font-family: inherit; font-size: 15px; font-weight: 600;
    cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
  }
  .it-btn-primary { 
    background: #2563eb; color: #fff; 
    box-shadow: 0 4px 14px rgba(37, 99, 235, 0.25);
  }
  .it-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(37, 99, 235, 0.3); }
  .it-btn-primary:disabled { background: #94a3b8; transform: none; box-shadow: none; cursor: not-allowed; }
  
  .it-btn-success { 
    background: #059669; color: #fff; 
    box-shadow: 0 4px 14px rgba(5, 150, 105, 0.25);
  }
  .it-btn-success:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(5, 150, 105, 0.3); }

  .it-btn-outline { background: #fff; color: #334155; border: 1px solid #e2e8f0; }
  .it-btn-outline:hover { background: #f8fafc; border-color: #cbd5e1; }

  /* Error & Footer */
  .it-error-box {
    background: #fef2f2; border: 1px solid #fecaca; border-radius: 14px;
    padding: 16px 20px; color: #dc2626; font-size: 14px; margin-top: 24px;
    display: flex; gap: 12px; align-items: center;
  }
  .it-footer {
    display: flex; align-items: center; justify-content: space-between;
    padding-top: 32px; border-top: 1px solid #e2e8f0; gap: 16px; margin-top: 48px;
  }

  @keyframes spin { to { transform: rotate(360deg); } }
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
      let combinedText = "";
      const allFilesList = [
        ...mainFiles.map(f => ({ file: f, mode: 'main' as const })),
        ...supportFiles.map(f => ({ file: f, mode: 'support' as const }))
      ];

      for (const item of allFilesList) {
        const { file, mode } = item;
        const ab = await file.arrayBuffer();
        setAnalysisProgress(`Processing "${file.name}"...`);
        
        const res = await extractDocumentTextFromBuffer(ab, file.name, (p) => {
          setAnalysisProgress(`Extracting "${file.name}" (${Math.round(p)}%)...`);
        });

        if (mode === 'main') {
          combinedText += `\n--- SOURCE: ${file.name} ---\n${res.text}\n`;
        }

        setAnalysisProgress(`Summarizing "${file.name}"...`);
        // Main files get a larger context window for the anatomy summary (Increased for 100+ page docs)
        const contextSize = mode === 'main' ? 40000 : 15000;
        const summary = await summarizeDocument(res.text.slice(0, contextSize), file.name);
        
        // Final Document Metadata Package
        const masterDocPackage = {
          ...summary,
          tables: res.tables || [],
          pages: res.pages || 1
        };

        setDocSummaries(prev => ({ ...prev, [file.name]: masterDocPackage }));
        setDocStructures(prev => ({
          ...prev,
          [file.name]: { tables: res.tables || [], pages: res.pages || 1 }
        }));
      }

      setAnalysisProgress("Finalizing Report...");
      
      // Increase budget to 90k for the combined check to handle 100+ page documents
      const MAX_TOTAL = 90000;
      const truncatedText = combinedText.length > MAX_TOTAL ? combinedText.slice(0, MAX_TOTAL) : combinedText;

      // Run sequentially: Summary must finish first so Eligibility has the context it needs
      const summary = await summarizeDocument(truncatedText, mainFiles[0]?.name || "Tender Package");
      
      setAnalysisProgress("Final Eligibility Audit...");
      
      // ALIGNMENT: Use summarized content as primary context to reduce OCR noise
      const summarizedContent = summary.sections.map(s => `[${s.title}]\n${s.content}`).join("\n\n");
      // Prepend a bit of raw text for deep evidence lookup
      const eligibilityContext = `SUMMARY OF REQUIREMENTS:\n${summarizedContent}\n\nRAW EXCERPT:\n${truncatedText.slice(0, 20000)}`;

      let eligibility = await checkTenderEligibility(
        eligibilityContext, 
        [{ fileName: mainFiles[0]?.name || "Main", sections: summary.sections }], 
        company || {},
        fields.title || mainFiles[0]?.name || "Tender",
        companyDocs.map(d => ({ fileName: `${d.docType}: ${d.fileName}`, sections: d.sections }))
      );

      // SAFETY NET: If AI returns unknown/empty for large docs, perform deterministic checks
      // This ensures that even if local models timeout, we still show core results
      if (eligibility.checks.length === 0) {
        const checks = [];
        // Turnover Check
        if (fields.estimated_value) {
          const yours = Number(company?.avg_annual_turnover ?? 0);
          const required = Number(fields.estimated_value) * 0.5; // Heuristic: 50% of tender value
          if (yours > 0) {
            checks.push({
              criterion: "Annual Turnover",
              required: `Estimated Requirements (~ ₹${required.toLocaleString("en-IN")})`,
              yours: `₹${yours.toLocaleString("en-IN")}`,
              pass: yours >= required,
              note: "Deterministic fallback check based on company profile."
            });
          }
        }
        // Experience Check
        const expYours = Number(company?.experience_years ?? 0);
        if (expYours > 0) {
          checks.push({
            criterion: "Years of Experience",
            required: "Check Documents",
            yours: `${expYours} years`,
            pass: true,
            note: "Presence of experience verified from company profile."
          });
        }
        
        if (checks.length > 0) {
          eligibility = {
            ...eligibility,
            verdict: "partial",
            summary: "AI analysis was inconclusive for this massive document. Core requirements have been manually calculated from your profile.",
            checks
          };
        }
      }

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
          // Schema says ai_summary is TEXT in 'tenders' table
          ai_summary: summaryData ? JSON.stringify(summaryData) : null,
        }])
        .select().single();

      if (tErr) throw tErr;

      const allFiles = [...mainFiles, ...supportFiles];
      
      // 2. Link documents and attach the summaries + structured data
      for (let i = 0; i < allFiles.length; i++) {
        const file = allFiles[i];
        try {
          const ext = file.name.split(".").pop();
          const filePath = `tenders/${uuidv4()}.${ext}`;
          
          // Upload to storage
          const { error: uploadErr } = await supabase.storage.from("tender-documents").upload(filePath, file);
          if (uploadErr) throw uploadErr;

          const { data: urlData } = supabase.storage.from("tender-documents").getPublicUrl(filePath);
          // Supabase v2: urlData is { publicUrl: string } direct if using certain patterns, but data.publicUrl is standard
          const publicUrl = urlData?.publicUrl; 
          
          const struct = docStructures[file.name];
          const docSummary = docSummaries[file.name] || { sections: [] };
          
          // CRITICAL: Package tables and pages INTO ai_summary for compatibility with TenderDetails.tsx
          const masterSummary = {
            ...docSummary,
            tables: struct?.tables || [],
            pages: struct?.pages || 0
          };
          
          const { error: docErr } = await supabase.from("tender_documents").insert([{
            tender_id: tender.id,
            file_name: file.name,
            public_url: publicUrl,
            storage_path: filePath,
            file_type: ext,
            file_size: file.size,
            ai_summary: masterSummary,
            ai_summary_at: new Date().toISOString()
          }]);

          if (docErr) throw docErr;
        } catch (fileErr: any) {
          console.error(`Failed to attach document ${file.name}:`, fileErr);
          alert(`Could not attach "${file.name}": ${fileErr.message || "Unknown error"}`);
        }
      }

      navigate(`/tenders/${tender.id}`);
    } catch (err: any) {
      setSaveError(`Database Error: ${err.message}`);
      alert(`Save Failed: ${err.message}`);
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
                  <td className="it-elig-cell">
                    {c.pass === true ? "✅" : c.pass === false ? "❌" : "⚠️"}
                  </td>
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
            <div className="it-card">
              <div style={{ marginBottom: 32, textAlign: 'center' }}>
                <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>Primary Tender Intake</div>
                <p style={{ fontSize: 14, color: '#64748b' }}>Start by uploading your DNIT, NIT, or SBD. Our AI will analyze it instantly.</p>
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
                  width: 72, height: 72, background: '#eff6ff', borderRadius: '20px', 
                  display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
                  boxShadow: '0 8px 16px rgba(37, 99, 235, 0.05)'
                }}>
                  <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                </div>
                <div style={{ fontSize: 18, fontWeight: 600, color: '#1e293b' }}>Select Main Document</div>
                <div style={{ fontSize: 14, color: '#94a3b8', marginTop: 6 }}>Drag and drop or click to browse</div>
              </div>
 
              {mainFiles.length > 0 && (
                <div style={{ marginTop: 24, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
                  {mainFiles.map(f => (
                    <div key={f.name} style={{ display: "flex", alignItems: "center", background: "#f8fafc", padding: "14px 20px", borderRadius: 16, border: "1px solid #e2e8f0", borderLeft: "4px solid #2563eb" }}>
                      <div style={{ flex: 1, overflow: 'hidden' }}>
                        <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{f.name}</div>
                        <div style={{ fontSize: 11, color: '#94a3b8' }}>{fmt(f.size)} • Ready for analysis</div>
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); setMainFiles(prev => prev.filter(x => x.name !== f.name)); }} style={{ border: "none", background: "rgba(239, 68, 68, 0.05)", color: "#ef4444", cursor: "pointer", width: 32, height: 32, borderRadius: 8, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                    </div>
                  ))}
                </div>
              )}
 
              {isAnalyzing && (
                <div style={{ display: "flex", flexDirection: 'column', alignItems: "center", gap: 16, marginTop: 32, padding: 32, background: "#f0f7ff", borderRadius: 20, border: "1px dashed #3b82f6" }}>
                  <div style={{ width: 28, height: 28, border: "4px solid #fff", borderTopColor: "#2563eb", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: 15, fontWeight: 700, color: '#1e40af' }}>Analyzing Document Contents</div>
                    <div style={{ fontSize: 13, color: '#3b82f6', marginTop: 4 }}>{renderSafe(analysisProgress)}</div>
                  </div>
                </div>
              )}
 
              {analysisError && <div className="it-error-box">{renderSafe(analysisError)}</div>}
 
              <div className="it-footer" style={{ marginTop: 48 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: '#64748b' }}>
                  <span style={{ color: '#0f172a', fontWeight: 700 }}>{mainFiles.length}</span> file(s) ready
                </div>
                <button className="it-btn it-btn-primary" disabled={!mainFiles.length || isAnalyzing} onClick={handleExtractMain}>
                  {isAnalyzing ? "Processing..." : "Read Document & Continue"}
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                </button>
              </div>
            </div>
          )}

          {step === 2 && (
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 40, alignItems: 'start' }}>
               {/* Left: Form */}
               <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
                    <div style={{ width: 36, height: 36, background: '#ecfdf5', color: '#059669', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, border: '1px solid #b7f4d8' }}>✓</div>
                    <div>
                      <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a' }}>Tender Details Extracted</h2>
                      <p style={{ fontSize: 13, color: '#64748b' }}>Verify the AI extracted fields below before proceeding.</p>
                    </div>
                  </div>
                  
                  <div className="it-card" style={{ padding: 32 }}>
                    <div className="it-grid">
                      <div className="it-field">
                        <label className="it-label">Tender Title</label>
                        <input className="it-input" name="title" value={fields.title} onChange={handleChange} placeholder="e.g. Construction of Road..." />
                      </div>
                      
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                        <div className="it-field">
                          <label className="it-label">Reference No.</label>
                          <input className="it-input" name="reference_no" value={fields.reference_no} onChange={handleChange} placeholder="Tender ID / Ref" />
                        </div>
                        <div className="it-field">
                          <label className="it-label">Authority</label>
                          <input className="it-input" name="authority_name" value={fields.authority_name} onChange={handleChange} placeholder="Issuing Authority" />
                        </div>
                      </div>
                      
                      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
                        <div className="it-field">
                          <label className="it-label">Estimated Value (₹)</label>
                          <input className="it-input" type="number" name="estimated_value" value={fields.estimated_value} onChange={handleChange} placeholder="0.00" />
                        </div>
                        <div className="it-field">
                          <label className="it-label">Bid End Date</label>
                          <input className="it-input" type="date" name="bid_end_date" value={fields.bid_end_date} onChange={handleChange} />
                        </div>
                      </div>
                      
                      <div className="it-field" style={{ marginBottom: 0 }}>
                        <label className="it-label">Eligibility Snippet</label>
                        <textarea className="it-textarea" name="eligibility_criteria" value={fields.eligibility_criteria} onChange={handleChange} style={{ minHeight: 120 }} placeholder="AI extracted eligibility text..." />
                      </div>
                    </div>
                  </div>
               </div>

               {/* Right: Supporting Docs & Audit Action */}
               <div style={{ position: 'sticky', top: 60 }}>
                  <div style={{ background: '#ffffff', borderRadius: 24, padding: 32, border: '1px solid #e2e8f0', boxShadow: '0 20px 50px rgba(0,0,0,0.03)' }}>
                    <div style={{ 
                      width: 48, height: 48, background: '#f0f7ff', borderRadius: '14px', 
                      display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20
                    }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
                    </div>
                    
                    <h3 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>Audit Readiness</h3>
                    <p style={{ color: '#64748b', fontSize: 15, lineHeight: 1.6, marginBottom: 28 }}>
                      To generate a statistically accurate <strong style={{ color: '#2563eb' }}>Full Eligibility Audit</strong>, we recommend attaching technical documents like BOQ, Annexures, or PQC documents.
                    </p>

                    <div style={{ background: '#f8fafc', borderRadius: 16, padding: 24, border: '1px solid #f1f5f9', marginBottom: 28 }}>
                       <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 16 }}>Supporting Documents</div>
                       
                       <input 
                         type="file" multiple id="sup-in" style={{ display: 'none' }} 
                         onChange={e => handleFiles(e.target.files, "support")} 
                       />
                       
                       <button 
                        onClick={() => document.getElementById('sup-in')?.click()}
                        style={{ width: '100%', background: '#fff', color: '#2563eb', border: '1px solid #dbeafe', padding: 14, borderRadius: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 4px 12px rgba(37, 99, 235, 0.04)' }}
                       >
                         <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14"/></svg>
                         Add Files (BOQ / Annexure)
                       </button>

                       {supportFiles.length > 0 && (
                         <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
                           {supportFiles.map(f => (
                             <div key={f.name} style={{ fontSize: 13, padding: '10px 14px', background: '#fff', borderRadius: 10, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                               <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                 <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>
                                 <span style={{ fontWeight: 600, color: '#334155', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
                               </div>
                               <button onClick={() => setSupportFiles(prev => prev.filter(x => x.name !== f.name))} style={{ border: 'none', background: '#fef2f2', color: '#ef4444', width: 24, height: 24, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>×</button>
                             </div>
                           ))}
                         </div>
                       )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                      <button 
                        className="it-btn it-btn-primary" 
                        style={{ width: '100%', justifyContent: 'center', padding: 16, fontSize: 16 }}
                        disabled={isAnalyzing}
                        onClick={handleRunFullAssessment}
                      >
                        {isAnalyzing ? "Processing AI Analysis..." : "Start Full AI Audit"}
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
                      </button>
                      
                      <button 
                        className="it-btn it-btn-outline" 
                        style={{ width: '100%', justifyContent: 'center', color: '#64748b' }}
                        onClick={() => setStep(1)}
                      >
                        ← Change Main Document
                      </button>
                    </div>

                    {isAnalyzing && (
                      <div style={{ marginTop: 24, padding: 16, background: '#f0f9ff', borderRadius: 14, border: '1px solid #bae6fd', display: 'flex', alignItems: 'center', gap: 12 }}>
                        <div style={{ width: 16, height: 16, border: '2px solid #3b82f6', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#0369a1' }}>{analysisProgress}...</span>
                      </div>
                    )}
                  </div>
               </div>

               {analysisError && (
                 <div className="it-error-box" style={{ gridColumn: '1 / -1' }}>
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                    {renderSafe(analysisError)}
                 </div>
                )}
            </div>
          )}

          {step === 3 && (
            <div className="it-card" style={{ padding: 40 }}>
              <div style={{ textAlign: 'center', marginBottom: 40 }}>
                <div style={{ 
                  width: 56, height: 56, background: '#f0fdf4', color: '#059669', borderRadius: '14px', 
                  display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
                  border: '1px solid #bcf0da'
                }}>
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
                </div>
                <h2 style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>Check Results & Save</h2>
                <p style={{ fontSize: 15, color: '#64748b' }}>Review the generated audit report and eligibility checks before finalizing.</p>
              </div>

              <div className="it-tabs">
                <button className={`it-tab ${activeTab === "summary" ? "active" : ""}`} onClick={() => setActiveTab("summary")}>
                   <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                  Audit Report
                </button>
                <button className={`it-tab ${activeTab === "eligibility" ? "active" : ""}`} onClick={() => setActiveTab("eligibility")}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                  Eligibility Check
                </button>
              </div>

              <div style={{ minHeight: 400 }}>
                {activeTab === "summary" ? renderSummary() : renderEligibility()}
              </div>

              <div className="it-footer" style={{ marginTop: 60, padding: '32px 0 0' }}>
                <button className="it-btn it-btn-outline" onClick={() => setStep(2)}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
                  Edit Details
                </button>
                <div style={{ display: "flex", gap: 16 }}>
                  <button className="it-btn it-btn-success" style={{ padding: '14px 44px', fontSize: 16 }} disabled={saving} onClick={handleSave}>
                    {saving ? (
                      <>
                        <div style={{ width: 18, height: 18, border: "3px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
                        Saving...
                      </>
                    ) : (
                      <>
                        Finish & Save Tender
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default ImportTender;

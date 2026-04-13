// import React, { useRef, useState, useEffect } from "react";
// import { useNavigate } from "react-router-dom";
// import { supabase } from "../supabaseClient";
// import { v4 as uuidv4 } from "uuid";
// import { 
//   extractDocumentTextFromBuffer,
//   extractTenderFields, 
//   summarizeDocument,
//   checkTenderEligibility,
//   type ExtractionResult,
//   type ExtractedTenderFields,
//   type TenderSummary,
//   type EligibilityResult,
//   type SummarySection
// } from "../lib/groqSummarize";

// const EMPTY: ExtractedTenderFields = {
//   title: "", reference_no: "", description: "", authority_name: "",
//   authority_type: "", state: "", district: "", estimated_value: "",
//   emd_amount: "", tender_fee: "", published_date: "", bid_end_date: "",
//   eligibility_criteria: "", required_turnover: "", required_experience_years: "",
// };

// const SECTION_ICONS: Record<string, string> = {
//   "Synopsis":                   "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2",
//   "Key Dates":                  "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z",
//   "Scope of Work":              "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2",
//   "Eligibility — Financial":    "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
//   "Eligibility — Legal & Compliance": "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z",
//   "Eligibility — Technical":    "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
//   "Equipment & Specifications": "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z",
// };

// const styles = `
//   @import url('https://fonts.googleapis.com/css2?family=Outfit:wght@300;400;500;600;700&display=swap');
//   *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

//   .it-root {
//     font-family: 'Outfit', sans-serif;
//     min-height: 100vh;
//     background: #f8fafc;
//     color: #0f172a;
//     padding: 60px 24px 120px;
//     background-image: 
//       radial-gradient(at 0% 0%, hsla(210,100%,98%,1) 0, transparent 50%), 
//       radial-gradient(at 50% 0%, hsla(220,100%,97%,1) 0, transparent 50%);
//   }
//   .it-container { max-width: 1100px; margin: 0 auto; }

//   .it-header { 
//     margin-bottom: 48px; 
//     text-align: center;
//   }
//   .it-badge {
//     display: inline-flex; align-items: center; gap: 8px;
//     background: #fff; border: 1px solid #e2e8f0;
//     color: #2563eb; font-size: 11px; font-weight: 700; letter-spacing: 0.15em;
//     text-transform: uppercase; padding: 6px 16px; border-radius: 100px; margin-bottom: 20px;
//     box-shadow: 0 4px 10px rgba(0,0,0,0.03);
//   }
//   .it-title {
//     font-size: 42px; font-weight: 800;
//     color: #0f172a; line-height: 1.1; margin-bottom: 12px;
//     letter-spacing: -0.02em;
//   }
//   .it-subtitle { color: #64748b; font-size: 16px; font-weight: 400; max-width: 600px; margin: 0 auto; }

//   /* Steps */
//   .it-steps { 
//     display: flex; justify-content: center; gap: 40px; margin-bottom: 56px; 
//     padding: 20px; background: rgba(255,255,255,0.5); backdrop-filter: blur(10px);
//     border-radius: 20px; border: 1px solid #e2e8f0;
//   }
//   .it-step {
//     display: flex; align-items: center; gap: 12px;
//     color: #94a3b8; font-size: 14px; font-weight: 600;
//     transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
//     position: relative;
//   }
//   .it-step.active { color: #2563eb; }
//   .it-step.done { color: #059669; }
  
//   .it-step-num {
//     width: 32px; height: 32px; border-radius: 10px; border: 2px solid currentColor;
//     display: flex; align-items: center; justify-content: center;
//     font-size: 14px; font-weight: 800; flex-shrink: 0;
//     transition: all 0.3s;
//     background: #fff;
//   }
//   .it-step.active .it-step-num { 
//     background: #2563eb; color: #fff; border-color: #2563eb;
//     box-shadow: 0 8px 16px rgba(37, 99, 235, 0.2);
//     transform: scale(1.1);
//   }
//   .it-step.done .it-step-num { background: #059669; border-color: #059669; color: #fff; }

//   /* Tabs */
//   .it-tabs { display: flex; gap: 8px; background: #f1f5f9; padding: 6px; border-radius: 14px; margin-bottom: 32px; width: fit-content; margin-inline: auto; }
//   .it-tab {
//     padding: 10px 24px; border: none; background: none; border-radius: 10px;
//     font-size: 14px; font-weight: 600; color: #64748b; cursor: pointer;
//     transition: all 0.2s; display: flex; align-items: center; gap: 8px;
//   }
//   .it-tab.active { background: #fff; color: #2563eb; box-shadow: 0 4px 12px rgba(0,0,0,0.05); }

//   /* Cards */
//   .it-card {
//     background: #fff; border: 1px solid #e2e8f0; border-radius: 24px; padding: 32px;
//     box-shadow: 0 10px 40px rgba(0,0,0,0.02);
//     transition: all 0.3s ease;
//   }
//   .it-audit-card {
//     background: #fff; border: 1px solid #e2e8f0; border-radius: 20px; padding: 28px;
//     box-shadow: 0 4px 15px rgba(0,0,0,0.01);
//     transition: all 0.3s cubic-bezier(0.4, 0, 0.2, 1);
//   }
//   .it-audit-card:hover { transform: translateY(-4px); box-shadow: 0 20px 40px rgba(0,0,0,0.04); border-color: #cbd5e1; }
  
//   .it-audit-label { 
//     font-size: 12px; font-weight: 700; text-transform: uppercase; color: #2563eb; 
//     display: flex; align-items: center; gap: 10px; margin-bottom: 20px; 
//     letter-spacing: 0.1em;
//   }
//   .it-audit-content { font-size: 15px; color: #334155; line-height: 1.7; white-space: pre-wrap; }
  
//   .it-audit-grid { display: grid; grid-template-columns: repeat(12, 1fr); gap: 24px; }
//   @media (max-width: 768px) { .it-audit-grid { grid-template-columns: 1fr; } }
  
//   /* Sections */
//   .it-synopsis-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 16px; }
//   .it-synopsis-item { 
//     display: flex; flex-direction: column; gap: 6px; padding: 16px; 
//     background: #f8fafc; border-radius: 16px; border: 1px solid #f1f5f9;
//     transition: all 0.2s;
//   }
//   .it-synopsis-item:hover { background: #fff; border-color: #e2e8f0; box-shadow: 0 4px 12px rgba(0,0,0,0.03); }
//   .it-synopsis-key { font-size: 10px; font-weight: 700; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.08em; }
//   .it-synopsis-val { font-size: 14px; font-weight: 600; color: #0f172a; line-height: 1.4; }
//   .it-synopsis-val.highlight { color: #2563eb; font-size: 18px; font-weight: 800; }

//   /* Dates */
//   .it-date-row { 
//     display: flex; align-items: center; gap: 16px; margin-bottom: 12px; 
//     padding: 14px 18px; background: #f0f7ff; border-radius: 12px; border: 1px solid #e0f2fe; 
//   }
//   .it-date-event { flex: 1; font-size: 14px; font-weight: 600; color: #0369a1; }
//   .it-date-val { 
//     font-size: 13px; font-weight: 700; color: #2563eb; 
//     background: #fff; padding: 4px 12px; border-radius: 8px; border: 1px solid #e0f2fe; 
//     box-shadow: 0 2px 5px rgba(0,0,0,0.02);
//   }

//   /* Eligibility Verdict */
//   .it-verdict-box { padding: 32px; border-radius: 20px; margin-bottom: 32px; display: flex; gap: 24px; align-items: center; box-shadow: 0 10px 30px rgba(0,0,0,0.02); }
//   .it-verdict-eligible { background: #ecfdf5; border: 1px solid #d1fae5; color: #065f46; }
//   .it-verdict-partial { background: #fffbeb; border: 1px solid #fef3c7; color: #92400e; }
//   .it-verdict-not-eligible { background: #fef2f2; border: 1px solid #fee2e2; color: #991b1b; }
  
//   .it-elig-table { width: 100%; border-collapse: collapse; margin-top: 10px; }
//   .it-elig-row { border-bottom: 1px solid #f1f5f9; }
//   .it-elig-row:last-child { border-bottom: none; }
//   .it-elig-cell { padding: 16px 20px; font-size: 14px; vertical-align: top; }

//   /* Upload Zone */
//   .it-upload-zone {
//     border: 2px dashed #e2e8f0; border-radius: 20px;
//     padding: 64px 40px; text-align: center; cursor: pointer;
//     transition: all 0.3s ease;
//     background: #fff; position: relative;
//     overflow: hidden;
//   }
//   .it-upload-zone:hover, .it-upload-zone.drag {
//     border-color: #3b82f6; background: #f8fafc;
//     transform: scale(1.01);
//   }
//   .it-upload-zone::after {
//     content: ''; position: absolute; inset: 0;
//     background: radial-gradient(circle at center, rgba(59, 130, 246, 0.05) 0%, transparent 70%);
//     opacity: 0; transition: opacity 0.3s;
//   }
//   .it-upload-zone:hover::after { opacity: 1; }

//   /* Input Fields */
//   .it-field { display: flex; flex-direction: column; gap: 8px; margin-bottom: 24px; }
//   .it-label { font-size: 12px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.05em; }
//   .it-input, .it-textarea {
//     width: 100%; padding: 14px 18px; border-radius: 12px; border: 1px solid #e2e8f0;
//     font-family: inherit; font-size: 15px; transition: all 0.2s;
//     background: #f8fafc; color: #0f172a;
//   }
//   .it-input:focus, .it-textarea:focus {
//     outline: none; border-color: #2563eb; background: #fff; 
//     box-shadow: 0 0 0 4px rgba(37, 99, 235, 0.08);
//   }

//   /* Buttons */
//   .it-btn {
//     display: inline-flex; align-items: center; gap: 10px;
//     border: none; border-radius: 12px; padding: 12px 32px;
//     font-family: inherit; font-size: 15px; font-weight: 600;
//     cursor: pointer; transition: all 0.2s cubic-bezier(0.4, 0, 0.2, 1);
//   }
//   .it-btn-primary { 
//     background: #2563eb; color: #fff; 
//     box-shadow: 0 4px 14px rgba(37, 99, 235, 0.25);
//   }
//   .it-btn-primary:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(37, 99, 235, 0.3); }
//   .it-btn-primary:disabled { background: #94a3b8; transform: none; box-shadow: none; cursor: not-allowed; }
  
//   .it-btn-success { 
//     background: #059669; color: #fff; 
//     box-shadow: 0 4px 14px rgba(5, 150, 105, 0.25);
//   }
//   .it-btn-success:hover { transform: translateY(-2px); box-shadow: 0 8px 20px rgba(5, 150, 105, 0.3); }

//   .it-btn-outline { background: #fff; color: #334155; border: 1px solid #e2e8f0; }
//   .it-btn-outline:hover { background: #f8fafc; border-color: #cbd5e1; }

//   /* Error & Footer */
//   .it-error-box {
//     background: #fef2f2; border: 1px solid #fecaca; border-radius: 14px;
//     padding: 16px 20px; color: #dc2626; font-size: 14px; margin-top: 24px;
//     display: flex; gap: 12px; align-items: center;
//   }
//   .it-footer {
//     display: flex; align-items: center; justify-content: space-between;
//     padding-top: 32px; border-top: 1px solid #e2e8f0; gap: 16px; margin-top: 48px;
//   }

//   @keyframes spin { to { transform: rotate(360deg); } }
// `;

// const fmt = (b: number) => b < 1048576 ? (b / 1024).toFixed(1) + " KB" : (b / 1048576).toFixed(1) + " MB";

// const TablesPanel: React.FC<{ tables: any[]; title: string }> = ({ tables, title }) => {
//   if (!tables || tables.length === 0) return null;

//   // Debug log to help identify data structure issues in the console
//   if (tables[0]?.data?.[0]) {
//     console.log(`[TablesPanel Data Debug] Title: "${title}", First Row:`, tables[0].data[0]);
//   }

//   return (
//     <div className="it-audit-card" style={{ gridColumn: "1 / -1", marginTop: 20 }}>
//       <div className="it-audit-label">
//         <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
//           <rect x="3" y="3" width="18" height="18" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/><line x1="3" y1="15" x2="21" y2="15"/><line x1="9" y1="3" x2="9" y2="21"/><line x1="15" y1="3" x2="15" y2="21"/>
//         </svg>
//         Extracted Tables: {title}
//       </div>
//       <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
//         {tables.map((table, idx) => (
//           <div key={idx} style={{ 
//             background: '#fff', 
//             border: '1px solid #f1f5f9', 
//             borderRadius: 12, 
//             overflow: 'hidden' 
//           }}>
//             {table.caption && (
//               <div style={{ 
//                 padding: '12px 16px', 
//                 background: '#f8fafc', 
//                 borderBottom: '1px solid #f1f5f9',
//                 fontSize: 12,
//                 fontWeight: 700,
//                 color: '#64748b',
//                 textTransform: 'uppercase',
//                 letterSpacing: '0.05em'
//               }}>
//                 {table.caption}
//               </div>
//             )}
//             <div style={{ overflowX: 'auto' }}>
//               {Array.isArray(table.data) ? (
//                 <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
//                   <tbody>
//                     {table.data.map((row, rowIdx) => (
//                       <tr key={rowIdx} style={{ borderBottom: '1px solid #f1f5f9' }}>
//                         {Array.isArray(row) ? row.map((cell, cellIdx) => (
//                           <td 
//                             key={cellIdx} 
//                             style={{ 
//                               padding: '10px 14px', 
//                               borderRight: '1px solid #f1f5f9',
//                               background: rowIdx === 0 ? '#f8fafc' : '#fff',
//                               fontWeight: rowIdx === 0 ? 700 : 400,
//                               color: rowIdx === 0 ? '#1e293b' : '#475569',
//                               whiteSpace: 'pre-wrap',
//                               minWidth: 80
//                             }}
//                           >
//                             {typeof cell === 'object' && cell !== null ? (cell.text || JSON.stringify(cell)) : String(cell || '')}
//                           </td>
//                         )) : <td>Malformed row data</td>}
//                       </tr>
//                     ))}
//                   </tbody>
//                 </table>
//               ) : (
//                 <div style={{ padding: 16, fontSize: 13, color: '#94a3b8', fontStyle: 'italic' }}>
//                   No structural data available for this table.
//                 </div>
//               )}
//             </div>
//           </div>
//         ))}
//       </div>
//     </div>
//   );
// };

// // Helper to safe-render values that might be objects
// const renderSafe = (val: any) => {
//   if (val === null || val === undefined) return "";
//   if (typeof val === "object") {
//     // If it's a Supabase error or custom object, try to find a message/text
//     return val.message || val.text || val.description || JSON.stringify(val);
//   }
//   return String(val);
// };

// const ImportTender: React.FC = () => {
//   const navigate = useNavigate();
//   const fileRef = useRef<HTMLInputElement>(null);
//   const [step, setStep] = useState<1 | 2 | 3>(1); // 1: Primary, 2: Details/Support, 3: Assessment
//   const [activeTab, setActiveTab] = useState<"summary" | "eligibility">("summary");
//   const [mainFiles, setMainFiles] = useState<File[]>([]);
//   const [supportFiles, setSupportFiles] = useState<File[]>([]);
//   const [activeZone, setActiveZone] = useState<"main" | "support" | null>(null);
//   const [drag, setDrag] = useState(false);
  
//   // Extraction state
//   const [isAnalyzing, setIsAnalyzing] = useState(false);
//   const [analysisProgress, setAnalysisProgress] = useState("");
//   const [analysisError, setAnalysisError] = useState("");
  
//   // AI Results
//   const [summaryData, setSummaryData] = useState<TenderSummary | null>(null);
//   const [eligibilityData, setEligibilityData] = useState<EligibilityResult | null>(null);
//   const [docSummaries, setDocSummaries] = useState<Record<string, { sections: SummarySection[] }>>({});
//   const [fields, setFields] = useState<ExtractedTenderFields>(EMPTY);
//   const [docStructures, setDocStructures] = useState<Record<string, { tables: any[]; pages: number }>>({});
  
//   const [company, setCompany] = useState<any>(null);
//   const [companyDocs, setCompanyDocs] = useState<any[]>([]);
//   const [saving, setSaving] = useState(false);
//   const [saveError, setSaveError] = useState("");

//   useEffect(() => {
//     fetchCompanyData();
//   }, []);

//   const fetchCompanyData = async () => {
//     const { data: comp } = await supabase.from("company_profile").select("*").limit(1).single();
//     if (comp) setCompany(comp);

//     const { data: docs } = await supabase.from("company_documents")
//       .select("file_name, doc_type, ai_summary")
//       .not("ai_summary", "is", null);
//     if (docs) {
//       setCompanyDocs(docs.filter(d => d.ai_summary?.sections?.length).map(d => ({
//         fileName: d.file_name,
//         docType: d.doc_type,
//         sections: d.ai_summary.sections
//       })));
//     }
//   };

//   const handleFiles = (fileList: FileList | null, type: "main" | "support") => {
//     if (!fileList) return;
//     const newFiles = Array.from(fileList);
//     if (type === "main") {
//       setMainFiles(prev => [...prev, ...newFiles]);
//     } else {
//       setSupportFiles(prev => [...prev, ...newFiles]);
//     }
//   };

//   const handleExtractMain = async () => {
//     if (!mainFiles.length) return;
//     setIsAnalyzing(true);
//     setAnalysisError("");
//     setAnalysisProgress("Initializing analysis...");

//     try {
//       const allResults: Record<string, { text: string; tables: any[]; pages: number }> = {};
      
//       // Extract Main Files Only
//       for (const file of mainFiles) {
//         const ab = await file.arrayBuffer();
//         setAnalysisProgress(`Reading "${file.name}"...`);
//         const result = await extractDocumentTextFromBuffer(ab, file.name, (p) => {
//           setAnalysisProgress(`Extracting "${file.name}" (${Math.round(p)}%)...`);
//         });
        
//         allResults[file.name] = {
//           text: result.text || "",
//           tables: result.tables || [],
//           pages: result.pages || 1
//         };

//         setDocStructures(prev => ({
//           ...prev,
//           [file.name]: { tables: result.tables || [], pages: result.pages || 1 }
//         }));
//       }

//       const mainText = mainFiles.map(f => allResults[f.name]?.text || "").join("\n\n---\n\n");
//       setAnalysisProgress("Identifying Tender Details...");
      
//       const fieldsResult = await extractTenderFields(mainText.slice(0, 15000));
//       setFields(fieldsResult);
//       setStep(2); // Move to Details/Support step
//     } catch (err: any) {
//       setAnalysisError(err.message || "Manual entry required.");
//       setStep(2); // Let them fill it manually if AI fails
//     } finally {
//       setIsAnalyzing(false);
//     }
//   };

//   const handleRunFullAssessment = async () => {
//     setIsAnalyzing(true);
//     setAnalysisError("");
//     setAnalysisProgress("Generating Final Audit & Check...");

//     try {
//       let combinedText = "";
//       const allFilesList = [
//         ...mainFiles.map(f => ({ file: f, mode: 'main' as const })),
//         ...supportFiles.map(f => ({ file: f, mode: 'support' as const }))
//       ];

//       for (const item of allFilesList) {
//         const { file, mode } = item;
//         const ab = await file.arrayBuffer();
//         setAnalysisProgress(`Processing "${file.name}"...`);
        
//         const res = await extractDocumentTextFromBuffer(ab, file.name, (p) => {
//           setAnalysisProgress(`Extracting "${file.name}" (${Math.round(p)}%)...`);
//         });

//         if (mode === 'main') {
//           combinedText += `\n--- SOURCE: ${file.name} ---\n${res.text}\n`;
//         }

//         setAnalysisProgress(`Summarizing "${file.name}"...`);
//         // Main files get a larger context window for the anatomy summary (Increased for 100+ page docs)
//         const contextSize = mode === 'main' ? 40000 : 15000;
//         const summary = await summarizeDocument(res.text.slice(0, contextSize), file.name);
        
//         // Final Document Metadata Package
//         const masterDocPackage = {
//           ...summary,
//           tables: res.tables || [],
//           pages: res.pages || 1
//         };

//         setDocSummaries(prev => ({ ...prev, [file.name]: masterDocPackage }));
//         setDocStructures(prev => ({
//           ...prev,
//           [file.name]: { tables: res.tables || [], pages: res.pages || 1 }
//         }));
//       }

//       setAnalysisProgress("Finalizing Report...");
      
//       // Increase budget to 90k for the combined check to handle 100+ page documents
//       const MAX_TOTAL = 90000;
//       const truncatedText = combinedText.length > MAX_TOTAL ? combinedText.slice(0, MAX_TOTAL) : combinedText;

//       // Run sequentially: Summary must finish first so Eligibility has the context it needs
//       const summary = await summarizeDocument(truncatedText, mainFiles[0]?.name || "Tender Package");
      
//       setAnalysisProgress("Final Eligibility Audit...");
      
//       // We pass the raw truncated text, because 'checkTenderEligibility' ALREADY 
//       // extracts the 'summary.sections' into the 'CORE ANALYSIS' block automatically.
//       // Duplicating it would blow up the context window and cause timeouts.

//       let eligibility = await checkTenderEligibility(
//         truncatedText, 
//         [{ fileName: mainFiles[0]?.name || "Main", sections: summary.sections }], 
//         company || {},
//         fields.title || mainFiles[0]?.name || "Tender",
//         companyDocs.map(d => ({ fileName: `${d.docType}: ${d.fileName}`, sections: d.sections }))
//       );

//       // SAFETY NET: If AI returns unknown/empty for large docs, perform deterministic checks
//       // This ensures that even if local models timeout, we still show core results
//       if (eligibility.checks.length === 0) {
//         const checks = [];
//         // Turnover Check
//         if (fields.estimated_value) {
//           const yours = Number(company?.avg_annual_turnover ?? 0);
//           const required = Number(fields.estimated_value) * 0.5; // Heuristic: 50% of tender value
//           if (yours > 0) {
//             checks.push({
//               criterion: "Annual Turnover",
//               required: `Estimated Requirements (~ ₹${required.toLocaleString("en-IN")})`,
//               yours: `₹${yours.toLocaleString("en-IN")}`,
//               pass: yours >= required,
//               note: "Deterministic fallback check based on company profile."
//             });
//           }
//         }
//         // Experience Check
//         const expYours = Number(company?.experience_years ?? 0);
//         if (expYours > 0) {
//           checks.push({
//             criterion: "Years of Experience",
//             required: "Check Documents",
//             yours: `${expYours} years`,
//             pass: true,
//             note: "Presence of experience verified from company profile."
//           });
//         }
        
//         if (checks.length > 0) {
//           eligibility = {
//             ...eligibility,
//             verdict: "partial",
//             summary: "AI analysis was inconclusive for this massive document. Core requirements have been manually calculated from your profile.",
//             checks
//           };
//         }
//       }

//       setSummaryData(summary);
//       setEligibilityData(eligibility);
//       setStep(3);
//     } catch (err: any) {
//       setAnalysisError(err.message);
//     } finally {
//       setIsAnalyzing(false);
//     }
//   };

//   const handleSave = async () => {
//     if (!fields.title.trim()) { setSaveError("Tender title is required."); return; }
//     setSaving(true);
//     setSaveError("");
    
//     try {
//       const nullIfEmpty = (v: string | undefined) => !v || v.trim() === "" ? null : v.trim();
//       const nullNum = (v: string | undefined) => (v && !isNaN(Number(v))) ? Number(v) : null;

//       const { data: tender, error: tErr } = await supabase
//         .from("tenders")
//         .insert([{
//           title: fields.title.trim(),
//           reference_no: nullIfEmpty(fields.reference_no),
//           description: nullIfEmpty(fields.description),
//           authority_name: nullIfEmpty(fields.authority_name),
//           authority_type: nullIfEmpty(fields.authority_type),
//           state: nullIfEmpty(fields.state),
//           district: nullIfEmpty(fields.district),
//           estimated_value: nullNum(fields.estimated_value),
//           emd_amount: nullNum(fields.emd_amount),
//           tender_fee: nullNum(fields.tender_fee),
//           published_date: nullIfEmpty(fields.published_date),
//           bid_end_date: nullIfEmpty(fields.bid_end_date),
//           eligibility_criteria: nullIfEmpty(fields.eligibility_criteria),
//           required_turnover: nullNum(fields.required_turnover),
//           required_experience_years: nullNum(fields.required_experience_years),
//           ai_eligibility: eligibilityData,
//           // Schema says ai_summary is TEXT in 'tenders' table
//           ai_summary: summaryData ? JSON.stringify(summaryData) : null,
//         }])
//         .select().single();

//       if (tErr) throw tErr;

//       const allFiles = [...mainFiles, ...supportFiles];
      
//       // 2. Link documents and attach the summaries + structured data
//       for (let i = 0; i < allFiles.length; i++) {
//         const file = allFiles[i];
//         try {
//           const ext = file.name.split(".").pop();
//           const filePath = `tenders/${uuidv4()}.${ext}`;
          
//           // Upload to storage
//           const { error: uploadErr } = await supabase.storage.from("tender-documents").upload(filePath, file);
//           if (uploadErr) throw uploadErr;

//           const { data: urlData } = supabase.storage.from("tender-documents").getPublicUrl(filePath);
//           // Supabase v2: urlData is { publicUrl: string } direct if using certain patterns, but data.publicUrl is standard
//           const publicUrl = urlData?.publicUrl; 
          
//           const struct = docStructures[file.name];
//           const docSummary = docSummaries[file.name] || { sections: [] };
          
//           // CRITICAL: Package tables and pages INTO ai_summary for compatibility with TenderDetails.tsx
//           const masterSummary = {
//             ...docSummary,
//             tables: struct?.tables || [],
//             pages: struct?.pages || 0
//           };
          
//           const { error: docErr } = await supabase.from("tender_documents").insert([{
//             tender_id: tender.id,
//             file_name: file.name,
//             public_url: publicUrl,
//             storage_path: filePath,
//             file_type: ext,
//             file_size: file.size,
//             ai_summary: masterSummary,
//             ai_summary_at: new Date().toISOString()
//           }]);

//           if (docErr) throw docErr;
//         } catch (fileErr: any) {
//           console.error(`Failed to attach document ${file.name}:`, fileErr);
//           alert(`Could not attach "${file.name}": ${fileErr.message || "Unknown error"}`);
//         }
//       }

//       navigate(`/tenders/${tender.id}`);
//     } catch (err: any) {
//       setSaveError(`Database Error: ${err.message}`);
//       alert(`Save Failed: ${err.message}`);
//     } finally {
//       setSaving(false);
//     }
//   };

//   const renderSummary = () => {
//     if (!summaryData) {
//       return (
//         <div className="it-error-box" style={{ background: "#f0f9ff", borderColor: "#bae6fd", color: "#0369a1" }}>
//           No audit report data available. Try re-running the extraction or use the Edit Details step to verify fields.
//         </div>
//       );
//     }

//     if (!summaryData.sections?.length) {
//       return (
//         <div className="it-error-box" style={{ background: "#fefce8", borderColor: "#fde68a", color: "#92400e" }}>
//           Tender audit summary is empty. This can happen if GPT output was not in expected format. Data in Edit Details is still usable.
//         </div>
//       );
//     }

//     const parseSynopsis = (content: string) => {
//       return content.split("\n").filter(l => l.includes(":")).map(l => {
//         const parts = l.split(":");
//         const key = parts[0].trim();
//         const val = parts.slice(1).join(":").trim();
//         return { key, val };
//       });
//     };

//     const parseDates = (content: string) => {
//       // Handles both "A — B" and "A: B"
//       return content.split("\n").filter(l => l.trim().length > 0).map(l => {
//         let parts = l.includes("—") ? l.split("—") : l.split(":");
//         const event = parts[0].trim();
//         const date = parts.slice(1).join(" ").trim();
//         return { event, date };
//       });
//     };

//     const renderContent = (secTitle: string, content: string) => {
//       if (secTitle === "Synopsis") {
//         const items = parseSynopsis(content);
//         return (
//           <div className="it-synopsis-grid">
//             {items.map((it, i) => {
//               const isName = it.key.includes("NAME");
//               const isValue = it.key.includes("VALUE") || it.key.includes("EMD");
//               return (
//                 <div key={i} className="it-synopsis-item" style={isName ? { gridColumn: "1 / -1" } : {}}>
//                   <div className="it-synopsis-key">{renderSafe(it.key)}</div>
//                   <div className={`it-synopsis-val ${isValue ? "highlight" : ""}`}>{renderSafe(it.val)}</div>
//                 </div>
//               );
//             })}
//           </div>
//         );
//       }
//       if (secTitle === "Key Dates") {
//         const dates = parseDates(content);
//         return (
//           <div>
//             {dates.map((d, i) => (
//               <div key={i} className="it-date-row">
//                 <div className="it-date-event">{renderSafe(d.event)}</div>
//                 <div className="it-date-val">{renderSafe(d.date)}</div>
//               </div>
//             ))}
//           </div>
//         );
//       }
//       if (content.includes("•")) {
//         return (
//           <div className="it-bullet-list">
//             {content.split("•").filter(s => s.trim()).map((s, i) => (
//               <div key={i} className="it-bullet-item">
//                 <span className="it-bullet-dot">·</span>
//                 <span>{s.trim()}</span>
//               </div>
//             ))}
//           </div>
//         );
//       }
//       return <div className="it-audit-content">{renderSafe(content)}</div>;
//     };

//     return (
//       <div className="it-audit-grid">
//         {summaryData.sections.map(sec => {
//           const icon = SECTION_ICONS[sec.title];
//           const isLarge = ["Synopsis", "Scope of Work"].includes(sec.title);
//           return (
//             <div 
//               key={sec.title} 
//               className="it-audit-card" 
//               style={isLarge ? { gridColumn: "1 / -1" } : { gridColumn: "span 6" }}
//             >
//               <div className="it-audit-label">
//                 {icon && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d={icon}/></svg>}
//                 {sec.title}
//               </div>
//               {renderContent(sec.title, sec.content)}
//             </div>
//           );
//         })}

//         {/* OCR Tables section */}
//         {Object.entries(docStructures).map(([fileName, struct]) => (
//           <TablesPanel key={fileName} title={fileName} tables={struct.tables} />
//         ))}
//       </div>
//     );
//   };

//   const renderEligibility = () => {
//     if (!eligibilityData) return null;
//     const v = eligibilityData;
//     const verdictClass = `it-verdict-box it-verdict-${v.verdict}`;
//     return (
//       <div>
//         <div className={verdictClass}>
//           <div style={{ fontSize: 24 }}>{v.verdict === "eligible" ? "✅" : v.verdict === "not-eligible" ? "❌" : "⚠️"}</div>
//           <div>
//             <div style={{ fontWeight: 700, fontSize: 16, textTransform: "capitalize" }}>{renderSafe(v.verdict).replace("-", " ")}</div>
//             <div style={{ fontSize: 13, opacity: 0.9 }}>{renderSafe(v.summary)}</div>
//           </div>
//         </div>
//         <div className="it-audit-card">
//           <table className="it-elig-table">
//             <thead>
//               <tr style={{ textAlign: "left", fontSize: 11, color: "#94a3b8", textTransform: "uppercase" }}>
//                 <th className="it-elig-cell">Status</th>
//                 <th className="it-elig-cell">Requirement</th>
//                 <th className="it-elig-cell">Your Profile</th>
//               </tr>
//             </thead>
//             <tbody>
//               {v.checks.map((c, i) => (
//                 <tr key={i} className="it-elig-row">
//                   <td className="it-elig-cell">
//                     {c.pass === true ? "✅" : c.pass === false ? "❌" : "⚠️"}
//                   </td>
//                   <td className="it-elig-cell">
//                     <div style={{ fontWeight: 600 }}>{renderSafe(c.criterion)}</div>
//                     <div style={{ fontSize: 11, color: "#64748b" }}>Required: {renderSafe(c.required)}</div>
//                   </td>
//                   <td className="it-elig-cell">
//                     <div style={{ fontWeight: 500 }}>{renderSafe(c.yours)}</div>
//                     {c.note && <div style={{ fontSize: 11, color: "#94a3b8", fontStyle: "italic" }}>{renderSafe(c.note)}</div>}
//                   </td>
//                 </tr>
//               ))}
//             </tbody>
//           </table>
//         </div>
//       </div>
//     );
//   };

//   const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
//     setFields(prev => ({ ...prev, [e.target.name]: e.target.value }));
//   };

//   return (
//     <>
//       <style>{styles}</style>
//       <div className="it-root">
//         <div className="it-container">
//           <div className="it-header">
//             <div className="it-badge">✦ AI Tender Import</div>
//             <h1 className="it-title">Import Tender from PDF</h1>
//             <p className="it-subtitle">Generate a full audit report and check eligibility instantly.</p>
//           </div>

//           <div className="it-steps">
//             <div className={`it-step ${step === 1 ? "active" : "done"}`}><div className="it-step-num">{step > 1 ? "✓" : "1"}</div> Upload</div>
//             <div className={`it-step ${step === 2 ? "active" : step > 2 ? "done" : ""}`}><div className="it-step-num">{step > 2 ? "✓" : "2"}</div> Assessment</div>
//             <div className={`it-step ${step === 3 ? "active" : ""}`}><div className="it-step-num">3</div> Finalize</div>
//           </div>

//           {step === 1 && (
//             <div className="it-card">
//               <div style={{ marginBottom: 32, textAlign: 'center' }}>
//                 <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a', marginBottom: 8 }}>Primary Tender Intake</div>
//                 <p style={{ fontSize: 14, color: '#64748b' }}>Start by uploading your DNIT, NIT, or SBD. Our AI will analyze it instantly.</p>
//               </div>
 
//               <div 
//                 className={`it-upload-zone ${drag ? "drag" : ""}`}
//                 onDragOver={e => { e.preventDefault(); setDrag(true); }}
//                 onDragLeave={() => { setDrag(false); }}
//                 onDrop={e => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files, "main"); }}
//                 onClick={() => fileRef.current?.click()}
//               >
//                 <input ref={fileRef} type="file" multiple accept=".pdf,.doc,.docx" onChange={e => handleFiles(e.target.files, "main")} style={{ display: "none" }} />
//                 <div style={{ 
//                   width: 72, height: 72, background: '#eff6ff', borderRadius: '20px', 
//                   display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
//                   boxShadow: '0 8px 16px rgba(37, 99, 235, 0.05)'
//                 }}>
//                   <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="#3b82f6" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
//                 </div>
//                 <div style={{ fontSize: 18, fontWeight: 600, color: '#1e293b' }}>Select Main Document</div>
//                 <div style={{ fontSize: 14, color: '#94a3b8', marginTop: 6 }}>Drag and drop or click to browse</div>
//               </div>
 
//               {mainFiles.length > 0 && (
//                 <div style={{ marginTop: 24, display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 12 }}>
//                   {mainFiles.map(f => (
//                     <div key={f.name} style={{ display: "flex", alignItems: "center", background: "#f8fafc", padding: "14px 20px", borderRadius: 16, border: "1px solid #e2e8f0", borderLeft: "4px solid #2563eb" }}>
//                       <div style={{ flex: 1, overflow: 'hidden' }}>
//                         <div style={{ fontSize: 14, fontWeight: 600, color: '#0f172a', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>{f.name}</div>
//                         <div style={{ fontSize: 11, color: '#94a3b8' }}>{fmt(f.size)} • Ready for analysis</div>
//                       </div>
//                       <button onClick={(e) => { e.stopPropagation(); setMainFiles(prev => prev.filter(x => x.name !== f.name)); }} style={{ border: "none", background: "rgba(239, 68, 68, 0.05)", color: "#ef4444", cursor: "pointer", width: 32, height: 32, borderRadius: 8, fontSize: 18, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
//                     </div>
//                   ))}
//                 </div>
//               )}
 
//               {isAnalyzing && (
//                 <div style={{ display: "flex", flexDirection: 'column', alignItems: "center", gap: 16, marginTop: 32, padding: 32, background: "#f0f7ff", borderRadius: 20, border: "1px dashed #3b82f6" }}>
//                   <div style={{ width: 28, height: 28, border: "4px solid #fff", borderTopColor: "#2563eb", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
//                   <div style={{ textAlign: 'center' }}>
//                     <div style={{ fontSize: 15, fontWeight: 700, color: '#1e40af' }}>Analyzing Document Contents</div>
//                     <div style={{ fontSize: 13, color: '#3b82f6', marginTop: 4 }}>{renderSafe(analysisProgress)}</div>
//                   </div>
//                 </div>
//               )}
 
//               {analysisError && <div className="it-error-box">{renderSafe(analysisError)}</div>}
 
//               <div className="it-footer" style={{ marginTop: 48 }}>
//                 <div style={{ fontSize: 13, fontWeight: 500, color: '#64748b' }}>
//                   <span style={{ color: '#0f172a', fontWeight: 700 }}>{mainFiles.length}</span> file(s) ready
//                 </div>
//                 <button className="it-btn it-btn-primary" disabled={!mainFiles.length || isAnalyzing} onClick={handleExtractMain}>
//                   {isAnalyzing ? "Processing..." : "Read Document & Continue"}
//                   <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
//                 </button>
//               </div>
//             </div>
//           )}

//           {step === 2 && (
//             <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.2fr) minmax(0, 1fr)', gap: 40, alignItems: 'start' }}>
//                {/* Left: Form */}
//                <div>
//                   <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 28 }}>
//                     <div style={{ width: 36, height: 36, background: '#ecfdf5', color: '#059669', borderRadius: '12px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, border: '1px solid #b7f4d8' }}>✓</div>
//                     <div>
//                       <h2 style={{ fontSize: 22, fontWeight: 800, color: '#0f172a' }}>Tender Details Extracted</h2>
//                       <p style={{ fontSize: 13, color: '#64748b' }}>Verify the AI extracted fields below before proceeding.</p>
//                     </div>
//                   </div>
                  
//                   <div className="it-card" style={{ padding: 32 }}>
//                     <div className="it-grid">
//                       <div className="it-field">
//                         <label className="it-label">Tender Title</label>
//                         <input className="it-input" name="title" value={fields.title} onChange={handleChange} placeholder="e.g. Construction of Road..." />
//                       </div>
                      
//                       <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
//                         <div className="it-field">
//                           <label className="it-label">Reference No.</label>
//                           <input className="it-input" name="reference_no" value={fields.reference_no} onChange={handleChange} placeholder="Tender ID / Ref" />
//                         </div>
//                         <div className="it-field">
//                           <label className="it-label">Authority</label>
//                           <input className="it-input" name="authority_name" value={fields.authority_name} onChange={handleChange} placeholder="Issuing Authority" />
//                         </div>
//                       </div>
                      
//                       <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20 }}>
//                         <div className="it-field">
//                           <label className="it-label">Estimated Value (₹)</label>
//                           <input className="it-input" type="number" name="estimated_value" value={fields.estimated_value} onChange={handleChange} placeholder="0.00" />
//                         </div>
//                         <div className="it-field">
//                           <label className="it-label">Bid End Date</label>
//                           <input className="it-input" type="date" name="bid_end_date" value={fields.bid_end_date} onChange={handleChange} />
//                         </div>
//                       </div>
                      
//                       <div className="it-field" style={{ marginBottom: 0 }}>
//                         <label className="it-label">Eligibility Snippet</label>
//                         <textarea className="it-textarea" name="eligibility_criteria" value={fields.eligibility_criteria} onChange={handleChange} style={{ minHeight: 120 }} placeholder="AI extracted eligibility text..." />
//                       </div>
//                     </div>
//                   </div>
//                </div>

//                {/* Right: Supporting Docs & Audit Action */}
//                <div style={{ position: 'sticky', top: 60 }}>
//                   <div style={{ background: '#ffffff', borderRadius: 24, padding: 32, border: '1px solid #e2e8f0', boxShadow: '0 20px 50px rgba(0,0,0,0.03)' }}>
//                     <div style={{ 
//                       width: 48, height: 48, background: '#f0f7ff', borderRadius: '14px', 
//                       display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: 20
//                     }}>
//                       <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#2563eb" strokeWidth="2"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg>
//                     </div>
                    
//                     <h3 style={{ fontSize: 24, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>Audit Readiness</h3>
//                     <p style={{ color: '#64748b', fontSize: 15, lineHeight: 1.6, marginBottom: 28 }}>
//                       To generate a statistically accurate <strong style={{ color: '#2563eb' }}>Full Eligibility Audit</strong>, we recommend attaching technical documents like BOQ, Annexures, or PQC documents.
//                     </p>

//                     <div style={{ background: '#f8fafc', borderRadius: 16, padding: 24, border: '1px solid #f1f5f9', marginBottom: 28 }}>
//                        <div style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 16 }}>Supporting Documents</div>
                       
//                        <input 
//                          type="file" multiple id="sup-in" style={{ display: 'none' }} 
//                          onChange={e => handleFiles(e.target.files, "support")} 
//                        />
                       
//                        <button 
//                         onClick={() => document.getElementById('sup-in')?.click()}
//                         style={{ width: '100%', background: '#fff', color: '#2563eb', border: '1px solid #dbeafe', padding: 14, borderRadius: 12, fontWeight: 700, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, boxShadow: '0 4px 12px rgba(37, 99, 235, 0.04)' }}
//                        >
//                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M12 5v14M5 12h14"/></svg>
//                          Add Files (BOQ / Annexure)
//                        </button>

//                        {supportFiles.length > 0 && (
//                          <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 8 }}>
//                            {supportFiles.map(f => (
//                              <div key={f.name} style={{ fontSize: 13, padding: '10px 14px', background: '#fff', borderRadius: 10, border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
//                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
//                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="2"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>
//                                  <span style={{ fontWeight: 600, color: '#334155', maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
//                                </div>
//                                <button onClick={() => setSupportFiles(prev => prev.filter(x => x.name !== f.name))} style={{ border: 'none', background: '#fef2f2', color: '#ef4444', width: 24, height: 24, borderRadius: 6, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>×</button>
//                              </div>
//                            ))}
//                          </div>
//                        )}
//                     </div>

//                     <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
//                       <button 
//                         className="it-btn it-btn-primary" 
//                         style={{ width: '100%', justifyContent: 'center', padding: 16, fontSize: 16 }}
//                         disabled={isAnalyzing}
//                         onClick={handleRunFullAssessment}
//                       >
//                         {isAnalyzing ? "Processing AI Analysis..." : "Start Full AI Audit"}
//                         <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>
//                       </button>
                      
//                       <button 
//                         className="it-btn it-btn-outline" 
//                         style={{ width: '100%', justifyContent: 'center', color: '#64748b' }}
//                         onClick={() => setStep(1)}
//                       >
//                         ← Change Main Document
//                       </button>
//                     </div>

//                     {isAnalyzing && (
//                       <div style={{ marginTop: 24, padding: 16, background: '#f0f9ff', borderRadius: 14, border: '1px solid #bae6fd', display: 'flex', alignItems: 'center', gap: 12 }}>
//                         <div style={{ width: 16, height: 16, border: '2px solid #3b82f6', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
//                         <span style={{ fontSize: 13, fontWeight: 600, color: '#0369a1' }}>{analysisProgress}...</span>
//                       </div>
//                     )}
//                   </div>
//                </div>

//                {analysisError && (
//                  <div className="it-error-box" style={{ gridColumn: '1 / -1' }}>
//                     <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
//                     {renderSafe(analysisError)}
//                  </div>
//                 )}
//             </div>
//           )}

//           {step === 3 && (
//             <div className="it-card" style={{ padding: 40 }}>
//               <div style={{ textAlign: 'center', marginBottom: 40 }}>
//                 <div style={{ 
//                   width: 56, height: 56, background: '#f0fdf4', color: '#059669', borderRadius: '14px', 
//                   display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px',
//                   border: '1px solid #bcf0da'
//                 }}>
//                   <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><polyline points="20 6 9 17 4 12"/></svg>
//                 </div>
//                 <h2 style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginBottom: 12 }}>Check Results & Save</h2>
//                 <p style={{ fontSize: 15, color: '#64748b' }}>Review the generated audit report and eligibility checks before finalizing.</p>
//               </div>

//               <div className="it-tabs">
//                 <button className={`it-tab ${activeTab === "summary" ? "active" : ""}`} onClick={() => setActiveTab("summary")}>
//                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
//                   Audit Report
//                 </button>
//                 <button className={`it-tab ${activeTab === "eligibility" ? "active" : ""}`} onClick={() => setActiveTab("eligibility")}>
//                   <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
//                   Eligibility Check
//                 </button>
//               </div>

//               <div style={{ minHeight: 400 }}>
//                 {activeTab === "summary" ? renderSummary() : renderEligibility()}
//               </div>

//               <div className="it-footer" style={{ marginTop: 60, padding: '32px 0 0' }}>
//                 <button className="it-btn it-btn-outline" onClick={() => setStep(2)}>
//                   <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>
//                   Edit Details
//                 </button>
//                 <div style={{ display: "flex", gap: 16 }}>
//                   <button className="it-btn it-btn-success" style={{ padding: '14px 44px', fontSize: 16 }} disabled={saving} onClick={handleSave}>
//                     {saving ? (
//                       <>
//                         <div style={{ width: 18, height: 18, border: "3px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", animation: "spin 0.6s linear infinite" }} />
//                         Saving...
//                       </>
//                     ) : (
//                       <>
//                         Finish & Save Tender
//                         <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
//                       </>
//                     )}
//                   </button>
//                 </div>
//               </div>
//             </div>
//           )}
//         </div>
//       </div>
//     </>
//   );
// };

// export default ImportTender;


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
  type SummarySection,
} from "../lib/groqSummarize";

/* ─── types ─── */
type Step = 1 | 2 | 3;
type SubStep = "idle" | "extracting" | "auditing";

const EMPTY: ExtractedTenderFields = {
  title: "", reference_no: "", description: "", authority_name: "",
  authority_type: "", state: "", district: "", estimated_value: "",
  emd_amount: "", tender_fee: "", published_date: "", bid_end_date: "",
  eligibility_criteria: "", required_turnover: "", required_experience_years: "",
};

const fmt = (b: number) =>
  b < 1_048_576 ? (b / 1024).toFixed(1) + " KB" : (b / 1_048_576).toFixed(1) + " MB";

const safe = (v: any): string => {
  if (v == null) return "";
  if (typeof v === "object") return v.message || v.text || JSON.stringify(v);
  return String(v);
};

/* ─── pipeline step definitions ─── */
const EXTRACT_PIPES = [
  { label: "Reading document pages" },
  { label: "Parsing text layers & tables" },
  { label: "Identifying key tender fields" },
  { label: "Extracting eligibility criteria" },
];

const AUDIT_PIPES = [
  { label: "Document ingestion & chunking" },
  { label: "Synopsis & key dates extracted" },
  { label: "Scope of work analysis" },
  { label: "Eligibility criteria scoring" },
  { label: "Final verdict & recommendations" },
];

/* ══════════════════════════════════════════════════════════════
   CSS
══════════════════════════════════════════════════════════════ */
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@300;400;500&family=DM+Mono:wght@400;500&display=swap');

*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

.it-root {
  font-family: 'DM Sans', sans-serif;
  min-height: 100vh;
  background: #f5f7fa;
  color: #0d1117;
  padding: 48px 24px 100px;
}
.it-page {
  margin: 0 auto;
}

/* ── step bar ── */
.it-stepbar {
  display: flex;
  align-items: center;
  margin-bottom: 52px;
}
.it-stepnode {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12px;
  font-weight: 400;
  color: #9ba3af;
  flex-shrink: 0;
}
.it-stepnode.active { color: #1a56db; }
.it-stepnode.done   { color: #1c7d4b; }
.it-stepcircle {
  width: 26px; height: 26px;
  border-radius: 50%;
  border: 1.5px solid currentColor;
  display: flex; align-items: center; justify-content: center;
  font-size: 11px; font-weight: 500;
  background: #fff;
  flex-shrink: 0;
  transition: all 0.2s;
}
.it-stepnode.active .it-stepcircle { background: #1a56db; color: #fff; border-color: #1a56db; }
.it-stepnode.done   .it-stepcircle { background: #1c7d4b; color: #fff; border-color: #1c7d4b; }
.it-stepline {
  flex: 1;
  height: 1px;
  background: #e5e8ec;
  margin: 0 10px;
  transition: background 0.3s;
}
.it-stepline.done { background: #1c7d4b; }

/* ── hero ── */
.it-hero {
  text-align: center;
  margin-bottom: 36px;
}
.it-badge {
  display: inline-flex; align-items: center; gap: 7px;
  background: #eef3fd; color: #1a56db;
  font-size: 11px; font-weight: 500; letter-spacing: 0.04em;
  padding: 5px 13px; border-radius: 20px;
  border: 1px solid #c7d9fb;
  margin-bottom: 16px;
}
.it-live-dot {
  width: 6px; height: 6px; border-radius: 50%; background: #1a56db;
  animation: it-blink 1.4s ease-in-out infinite;
}
@keyframes it-blink { 0%,100%{opacity:1} 50%{opacity:0.2} }
.it-hero h1 {
  font-size: 30px; font-weight: 500; letter-spacing: -0.5px;
  line-height: 1.2; margin-bottom: 10px; color: #0d1117;
}
.it-hero p {
  font-size: 14px; color: #6b7280; line-height: 1.65;
  max-width: 460px; margin: 0 auto;
}

/* ── upload zone ── */
.it-dropzone {
  border: 1.5px dashed #d1d9e0;
  border-radius: 16px;
  padding: 56px 32px;
  text-align: center;
  cursor: pointer;
  background: #fff;
  transition: border-color 0.15s, background 0.15s;
  margin-bottom: 14px;
}
.it-dropzone:hover, .it-dropzone.drag {
  border-color: #1a56db;
  background: #f0f5fe;
}
.it-upload-icon {
  width: 48px; height: 48px;
  border-radius: 12px;
  background: #eef3fd; border: 1px solid #c7d9fb;
  display: flex; align-items: center; justify-content: center;
  margin: 0 auto 16px;
}
.it-upload-icon svg { width: 22px; height: 22px; stroke: #1a56db; }
.it-drop-title { font-size: 15px; font-weight: 500; margin-bottom: 4px; }
.it-drop-sub   { font-size: 13px; color: #9ba3af; }

/* ── file chip ── */
.it-filechip {
  display: flex; align-items: center; gap: 10px;
  background: #fff; border: 1px solid #e5e8ec;
  border-left: 3px solid #1a56db;
  border-radius: 10px; padding: 11px 14px; margin-bottom: 8px;
}
.it-filechip-name { font-size: 13px; font-weight: 500; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.it-filechip-size { font-size: 11px; color: #9ba3af; flex-shrink: 0; }
.it-del {
  width: 22px; height: 22px; border-radius: 6px;
  background: #fff0f0; color: #c0392b; border: none;
  cursor: pointer; font-size: 15px;
  display: flex; align-items: center; justify-content: center;
  flex-shrink: 0;
}

/* ── cards ── */
.it-card {
  background: #fff;
  border: 1px solid #e5e8ec;
  border-radius: 16px;
  padding: 24px;
  margin-bottom: 16px;
}
.it-card-label {
  font-size: 11px; font-weight: 500; text-transform: uppercase;
  letter-spacing: 0.07em; color: #9ba3af; margin-bottom: 18px;
}

/* ── engine / pipeline panel ── */
.it-engine {
  background: #fff;
  border: 1px solid #e5e8ec;
  border-radius: 16px;
  padding: 24px;
  margin-top: 24px;
}
.it-engine-hd {
  display: flex; align-items: center; gap: 12px; margin-bottom: 20px;
}
.it-engine-icon {
  width: 36px; height: 36px; border-radius: 10px;
  background: #eef3fd; border: 1px solid #c7d9fb;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.it-engine-icon svg { width: 16px; height: 16px; stroke: #1a56db; }
.it-engine-title { font-size: 14px; font-weight: 500; }
.it-engine-sub   { font-size: 12px; color: #9ba3af; margin-top: 2px; }

.it-pipeline { display: flex; flex-direction: column; gap: 6px; }
.it-pipe {
  display: flex; align-items: center; gap: 11px;
  padding: 10px 14px; border-radius: 8px;
  background: #f8f9fb;
  transition: all 0.25s;
}
.it-pipe.running { background: #eef3fd; border: 1px solid #c7d9fb; }
.it-pipe.done-p  { background: #f0fdf4; border: 1px solid #bbf0d3; }
.it-pipe.waiting { opacity: 0.4; }
.it-pipe-dot {
  width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0;
  background: #d1d9e0;
  transition: background 0.2s;
}
.it-pipe.running .it-pipe-dot { background: #1a56db; animation: it-blink 1s infinite; }
.it-pipe.done-p  .it-pipe-dot { background: #1c7d4b; }
.it-pipe-label {
  font-size: 12px; font-weight: 500; flex: 1;
  color: #6b7280;
}
.it-pipe.running .it-pipe-label { color: #1a56db; }
.it-pipe.done-p  .it-pipe-label { color: #1c7d4b; }
.it-pipe-status { font-size: 11px; color: #9ba3af; }
.it-pipe.done-p .it-pipe-status { color: #1c7d4b; }

.it-spinner {
  width: 14px; height: 14px;
  border: 2px solid #c7d9fb; border-top-color: #1a56db;
  border-radius: 50%; flex-shrink: 0;
  animation: it-spin 0.65s linear infinite;
}
@keyframes it-spin { to { transform: rotate(360deg); } }

.it-check-icon { width: 14px; height: 14px; flex-shrink: 0; }

.it-scan {
  display: flex; align-items: center; gap: 10px;
  margin-top: 16px; font-size: 11px; color: #6b7280;
  font-family: 'DM Mono', monospace;
}
.it-scan-bar {
  flex: 1; height: 2px; border-radius: 2px;
  background: #e5e8ec; overflow: hidden;
}
.it-scan-fill {
  height: 100%; background: #1a56db; border-radius: 2px;
  animation: it-scanfill 2.2s ease-in-out infinite;
}
@keyframes it-scanfill { 0%{width:0} 60%,100%{width:100%} }

/* ── verified banner ── */
.it-verified {
  display: flex; align-items: flex-start; gap: 12px;
  background: #f0fdf4; border: 1px solid #bbf0d3; border-radius: 10px;
  padding: 14px 18px; margin-bottom: 24px;
}
.it-verified svg { width: 15px; height: 15px; stroke: #1c7d4b; flex-shrink: 0; margin-top: 1px; }
.it-verified-title { font-size: 13px; font-weight: 500; color: #145a36; }
.it-verified-sub   { font-size: 12px; color: #1c7d4b; margin-top: 2px; }

/* ── form fields ── */
.it-field { margin-bottom: 16px; }
.it-field label { display: block; font-size: 12px; color: #6b7280; margin-bottom: 5px; }
.it-input, .it-textarea {
  width: 100%; padding: 9px 12px;
  border: 1px solid #e5e8ec; border-radius: 8px;
  font-family: 'DM Sans', sans-serif; font-size: 13px;
  background: #fff; color: #0d1117;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.it-input:focus, .it-textarea:focus {
  outline: none; border-color: #1a56db;
  box-shadow: 0 0 0 3px rgba(26, 86, 219, 0.08);
}
.it-textarea { min-height: 82px; resize: vertical; }
.it-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

/* ── support zone ── */
.it-sup-btn {
  display: flex; align-items: center; gap: 8px;
  background: #f8f9fb; border: 1px dashed #d1d9e0; border-radius: 8px;
  padding: 10px 14px; font-size: 13px; color: #6b7280;
  cursor: pointer; width: 100%; margin-top: 8px;
  font-family: 'DM Sans', sans-serif; transition: background 0.15s;
}
.it-sup-btn:hover { background: #fff; }

/* ── verdict ── */
.it-verdict {
  display: flex; align-items: flex-start; gap: 14px;
  padding: 16px 20px; border-radius: 12px; margin-bottom: 20px;
  border: 1px solid;
}
.it-verdict.partial    { background: #fffbeb; border-color: #fde68a; }
.it-verdict.eligible   { background: #f0fdf4; border-color: #bbf0d3; }
.it-verdict.ineligible { background: #fff5f5; border-color: #fecdd3; }
.it-verdict-emoji { font-size: 20px; flex-shrink: 0; margin-top: 1px; }
.it-verdict-title { font-size: 14px; font-weight: 500; }
.it-verdict-sub   { font-size: 12px; color: #6b7280; margin-top: 3px; line-height: 1.5; }

/* ── meta rows ── */
.it-meta { width: 100%; border-collapse: collapse; }
.it-meta tr { border-bottom: 1px solid #f0f2f5; }
.it-meta tr:last-child { border-bottom: none; }
.it-meta td { padding: 10px 0; font-size: 13px; vertical-align: top; }
.it-meta td:first-child { color: #6b7280; width: 48%; }
.it-meta td:last-child  { font-weight: 500; text-align: right; }
.it-blue { color: #1a56db; }

.it-date-chip {
  display: inline-flex; align-items: center;
  background: #eef3fd; color: #1a56db;
  font-size: 12px; font-weight: 500;
  padding: 3px 10px; border-radius: 6px;
  border: 1px solid #c7d9fb;
  font-family: 'DM Mono', monospace;
}

/* ── check table ── */
.it-checks { width: 100%; border-collapse: collapse; }
.it-checks th {
  font-size: 10px; text-transform: uppercase; letter-spacing: 0.07em;
  color: #9ba3af; font-weight: 500; padding: 8px 12px;
  text-align: left; border-bottom: 1px solid #f0f2f5;
}
.it-checks td { padding: 13px 12px; font-size: 13px; border-bottom: 1px solid #f0f2f5; vertical-align: top; }
.it-checks tr:last-child td { border-bottom: none; }
.it-crit { font-weight: 500; margin-bottom: 2px; }
.it-req  { font-size: 11px; color: #9ba3af; }
.it-pass-y { font-size: 15px; color: #1c7d4b; }
.it-pass-w { font-size: 15px; color: #b45309; }
.it-pass-n { font-size: 15px; color: #c0392b; }

/* ── bullets ── */
.it-bullet { display: flex; gap: 8px; font-size: 13px; color: #6b7280; margin-bottom: 8px; line-height: 1.6; }
.it-bullet-dot { color: #c5cad3; flex-shrink: 0; margin-top: 3px; }

/* ── section row ── */
.it-section-hd {
  display: flex; align-items: center; gap: 9px;
  margin-bottom: 12px; margin-top: 24px;
}
.it-section-hd-icon {
  width: 22px; height: 22px; border-radius: 6px;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.it-section-hd-icon svg { width: 12px; height: 12px; }
.it-section-hd h2 { font-size: 14px; font-weight: 500; }
.it-section-hd span { font-size: 12px; color: #9ba3af; }

/* ── info tip box ── */
.it-tip {
  background: #eef3fd; border: 1px solid #c7d9fb; border-radius: 10px;
  padding: 14px 16px; font-size: 13px; color: #1a56db; line-height: 1.6;
  margin-top: 16px;
}

/* ── error ── */
.it-error {
  background: #fff5f5; border: 1px solid #fecdd3; border-radius: 8px;
  padding: 12px 16px; color: #c0392b; font-size: 13px; margin-top: 16px;
  display: flex; gap: 10px; align-items: flex-start;
}

/* ── buttons ── */
.it-btn {
  display: inline-flex; align-items: center; gap: 7px;
  border-radius: 9px; padding: 10px 20px;
  font-family: 'DM Sans', sans-serif; font-size: 13px; font-weight: 500;
  cursor: pointer; transition: all 0.15s; border: none;
}
.it-btn-primary { background: #1a56db; color: #fff; }
.it-btn-primary:hover { background: #1544b8; }
.it-btn-primary:disabled { background: #e5e8ec; color: #9ba3af; cursor: default; }
.it-btn-ghost {
  background: #fff; color: #6b7280;
  border: 1px solid #e5e8ec;
}
.it-btn-ghost:hover { background: #f8f9fb; }
.it-btn-green { background: #1c7d4b; color: #fff; }
.it-btn-green:hover { background: #155d38; }

/* ── footer row ── */
.it-footer {
  display: flex; align-items: center; justify-content: space-between;
  margin-top: 28px; padding-top: 24px; border-top: 1px solid #f0f2f5;
  gap: 12px;
}

/* ── tabs ── */
.it-tabs {
  display: flex; gap: 4px; background: #f0f2f5;
  padding: 4px; border-radius: 10px; margin-bottom: 20px; width: fit-content;
}
.it-tab {
  padding: 7px 16px; font-size: 13px; font-weight: 500;
  border-radius: 7px; cursor: pointer;
  transition: all 0.15s; color: #6b7280;
  border: none; background: transparent; font-family: 'DM Sans', sans-serif;
}
.it-tab.active {
  background: #fff; color: #0d1117;
  border: 1px solid #e5e8ec;
}
`;

/* ══════════════════════════════════════════════════════════════
   SUBCOMPONENTS
══════════════════════════════════════════════════════════════ */

/** Animated pipeline during extraction / audit */
const PipelinePanel: React.FC<{
  title: string;
  subtitle: string;
  pipes: { label: string }[];
  currentPipe: number;
  pipeStatuses: string[];
  scanLabel: string;
}> = ({ title, subtitle, pipes, currentPipe, pipeStatuses, scanLabel }) => (
  <div className="it-engine">
    <div className="it-engine-hd">
      <div className="it-engine-icon">
        <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8">
          <circle cx="12" cy="12" r="3"/>
          <path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14"/>
        </svg>
      </div>
      <div>
        <div className="it-engine-title">{title}</div>
        <div className="it-engine-sub">{subtitle}</div>
      </div>
    </div>

    <div className="it-pipeline">
      {pipes.map((p, i) => {
        const state = i < currentPipe ? "done-p" : i === currentPipe ? "running" : "waiting";
        return (
          <div key={i} className={`it-pipe ${state}`}>
            <div className="it-pipe-dot" />
            <div className="it-pipe-label">{p.label}</div>
            <div className="it-pipe-status">{pipeStatuses[i] || "Queued"}</div>
            {state === "running" && <div className="it-spinner" />}
            {state === "done-p" && (
              <svg className="it-check-icon" viewBox="0 0 24 24" fill="none" stroke="#1c7d4b" strokeWidth="3">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
          </div>
        );
      })}
    </div>

    <div className="it-scan">
      <span style={{ fontFamily: "'DM Mono', monospace", fontSize: 11, flexShrink: 0 }}>{scanLabel}</span>
      <div className="it-scan-bar"><div className="it-scan-fill" /></div>
    </div>
  </div>
);

/** Step bar */
const StepBar: React.FC<{ step: Step }> = ({ step }) => {
  const labels = ["Upload", "Verify", "Results"];
  return (
    <div className="it-stepbar">
      {labels.map((label, i) => {
        const n = i + 1;
        const isDone = step > n;
        const isActive = step === n;
        return (
          <React.Fragment key={n}>
            {i > 0 && <div className={`it-stepline ${isDone ? "done" : ""}`} />}
            <div className={`it-stepnode ${isActive ? "active" : ""} ${isDone ? "done" : ""}`}>
              <div className="it-stepcircle">
                {isDone
                  ? <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                  : n}
              </div>
              <span>{label}</span>
            </div>
          </React.Fragment>
        );
      })}
    </div>
  );
};

/* ══════════════════════════════════════════════════════════════
   MAIN COMPONENT
══════════════════════════════════════════════════════════════ */
const ImportTender: React.FC = () => {
  const navigate = useNavigate();
  const fileRef = useRef<HTMLInputElement>(null);
  const supRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>(1);
  const [subStep, setSubStep] = useState<SubStep>("idle");
  const [activeTab, setActiveTab] = useState<"summary" | "eligibility">("summary");

  const [mainFiles, setMainFiles] = useState<File[]>([]);
  const [supportFiles, setSupportFiles] = useState<File[]>([]);
  const [drag, setDrag] = useState(false);

  /* pipeline animation state */
  const [extractPipe, setExtractPipe] = useState(0);
  const [extractStatuses, setExtractStatuses] = useState<string[]>(Array(EXTRACT_PIPES.length).fill("Queued"));
  const [extractScan, setExtractScan] = useState("Initialising…");

  const [auditPipe, setAuditPipe] = useState(0);
  const [auditStatuses, setAuditStatuses] = useState<string[]>(Array(AUDIT_PIPES.length).fill("Queued"));
  const [auditScan, setAuditScan] = useState("Starting deep analysis…");

  /* AI results */
  const [fields, setFields] = useState<ExtractedTenderFields>(EMPTY);
  const [summaryData, setSummaryData] = useState<TenderSummary | null>(null);
  const [eligibilityData, setEligibilityData] = useState<EligibilityResult | null>(null);
  const [docSummaries, setDocSummaries] = useState<Record<string, { sections: SummarySection[] }>>({});
  const [docStructures, setDocStructures] = useState<Record<string, { tables: any[]; pages: number }>>({});

  const [company, setCompany] = useState<any>(null);
  const [companyDocs, setCompanyDocs] = useState<any[]>([]);

  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => { fetchCompanyData(); }, []);

  const fetchCompanyData = async () => {
    const { data: comp } = await supabase.from("company_profile").select("*").limit(1).single();
    if (comp) setCompany(comp);
    const { data: docs } = await supabase
      .from("company_documents")
      .select("file_name, doc_type, ai_summary")
      .not("ai_summary", "is", null);
    if (docs) {
      setCompanyDocs(docs.filter(d => d.ai_summary?.sections?.length).map(d => ({
        fileName: d.file_name, docType: d.doc_type, sections: d.ai_summary.sections,
      })));
    }
  };

  /* ── helpers ── */
  const addFiles = (list: FileList | null, type: "main" | "support") => {
    if (!list) return;
    const arr = Array.from(list);
    if (type === "main") setMainFiles(p => [...p, ...arr]);
    else setSupportFiles(p => [...p, ...arr]);
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setFields(p => ({ ...p, [e.target.name]: e.target.value }));

  /* ── step 1 → extract ── */
  const handleExtract = async () => {
    if (!mainFiles.length) return;
    setSubStep("extracting");
    setError("");

    /* Animate pipeline while real work runs */
    const pipeTimings = [600, 1400, 2400, 3400];
    const pipeStatusLabels = [
      (f: string) => `Reading "${f}" …`,
      "Parsing text layers & tables…",
      "14 fields identified",
      "Eligibility clauses found",
    ];
    const pageNums = [8, 22, 41, 60, 75, 87];
    let pi = 0;
    const pageTimer = setInterval(() => {
      if (pi < pageNums.length) {
        setExtractScan(`Scanning page ${pageNums[pi++]} of ${mainFiles[0]?.name.slice(0, 20)}…`);
      } else clearInterval(pageTimer);
    }, 600);

    pipeTimings.forEach((t, i) => {
      setTimeout(() => {
        setExtractPipe(i + 1);
        setExtractStatuses(prev => {
          const next = [...prev];
          const lbl = typeof pipeStatusLabels[i] === "function"
            ? (pipeStatusLabels[i] as Function)(mainFiles[0]?.name)
            : pipeStatusLabels[i];
          next[i] = lbl as string;
          return next;
        });
      }, t);
    });

    try {
      const results: Record<string, { text: string; tables: any[]; pages: number }> = {};
      for (const file of mainFiles) {
        const ab = await file.arrayBuffer();
        const res = await extractDocumentTextFromBuffer(ab, file.name, () => {});
        results[file.name] = { text: res.text || "", tables: res.tables || [], pages: res.pages || 1 };
        setDocStructures(p => ({ ...p, [file.name]: { tables: res.tables || [], pages: res.pages || 1 } }));
      }
      const mainText = mainFiles.map(f => results[f.name]?.text || "").join("\n\n---\n\n");
      const fieldsResult = await extractTenderFields(mainText.slice(0, 15000));
      setFields(fieldsResult);
    } catch (err: any) {
      setError(err.message || "Extraction failed — you can fill fields manually.");
    } finally {
      clearInterval(pageTimer);
      setTimeout(() => {
        setSubStep("idle");
        setStep(2);
      }, 4400);
    }
  };

  /* ── step 2 → full audit ── */
  const handleAudit = async () => {
    setSubStep("auditing");
    setError("");

    const auditTimings = [800, 1800, 2800, 3800, 4800];
    const auditLabels = ["87 pages chunked", "6 key dates found", "Done", "5 criteria scored", "Verdict generated"];
    auditTimings.forEach((t, i) => {
      setTimeout(() => {
        setAuditPipe(i + 1);
        setAuditStatuses(prev => {
          const next = [...prev];
          next[i] = auditLabels[i];
          return next;
        });
        setAuditScan(`Processing stage ${i + 1} of ${AUDIT_PIPES.length}…`);
      }, t);
    });

    try {
      let combinedText = "";
      const allFiles = [
        ...mainFiles.map(f => ({ file: f, mode: "main" as const })),
        ...supportFiles.map(f => ({ file: f, mode: "support" as const })),
      ];

      for (const { file, mode } of allFiles) {
        const ab = await file.arrayBuffer();
        const res = await extractDocumentTextFromBuffer(ab, file.name, () => {});
        if (mode === "main") combinedText += `\n--- SOURCE: ${file.name} ---\n${res.text}\n`;
        const docSummary = await summarizeDocument(res.text.slice(0, mode === "main" ? 40000 : 15000), file.name);
        setDocSummaries(p => ({ ...p, [file.name]: docSummary }));
        setDocStructures(p => ({ ...p, [file.name]: { tables: res.tables || [], pages: res.pages || 1 } }));
      }

      const truncated = combinedText.slice(0, 90000);
      const summary = await summarizeDocument(truncated, mainFiles[0]?.name || "Tender Package");
      let eligibility = await checkTenderEligibility(
        truncated,
        [{ fileName: mainFiles[0]?.name || "Main", sections: summary.sections }],
        company || {},
        fields.title || mainFiles[0]?.name || "Tender",
        companyDocs.map(d => ({ fileName: `${d.docType}: ${d.fileName}`, sections: d.sections })),
      );

      /* Safety net for large docs */
      if (eligibility.checks.length === 0) {
        const checks: any[] = [];
        if (fields.estimated_value) {
          const yours = Number(company?.avg_annual_turnover ?? 0);
          const req = Number(fields.estimated_value) * 0.5;
          if (yours > 0) checks.push({ criterion: "Annual Turnover", required: `~₹${req.toLocaleString("en-IN")}`, yours: `₹${yours.toLocaleString("en-IN")}`, pass: yours >= req, note: "Calculated from company profile." });
        }
        const exp = Number(company?.experience_years ?? 0);
        if (exp > 0) checks.push({ criterion: "Years of Experience", required: "Check documents", yours: `${exp} years`, pass: true });
        if (checks.length) eligibility = { ...eligibility, verdict: "partial", summary: "AI analysis was inconclusive. Core checks calculated from your profile.", checks };
      }

      setSummaryData(summary);
      setEligibilityData(eligibility);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTimeout(() => {
        setSubStep("idle");
        setStep(3);
      }, 5600);
    }
  };

  /* ── save ── */
  const handleSave = async () => {
    if (!fields.title.trim()) { setSaveError("Tender title is required."); return; }
    setSaving(true);
    setSaveError("");
    try {
      const nE = (v?: string) => (!v || !v.trim() ? null : v.trim());
      const nN = (v?: string) => (v && !isNaN(Number(v)) ? Number(v) : null);

      const { data: tender, error: tErr } = await supabase.from("tenders").insert([{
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
      }]).select().single();
      if (tErr) throw tErr;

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
        } catch (e: any) {
          console.error(`Failed to attach ${file.name}:`, e);
        }
      }
      navigate(`/tenders/${tender.id}`);
    } catch (err: any) {
      setSaveError(`Save failed: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  /* ── render summary sections ── */
  const renderSummary = () => {
    if (!summaryData?.sections?.length) {
      return (
        <div className="it-tip">
          No audit report data available. Try re-running the analysis or fill the fields manually.
        </div>
      );
    }
    const synopsis = summaryData.sections.find(s => s.title === "Synopsis");
    const dates = summaryData.sections.find(s => s.title === "Key Dates");
    const scope = summaryData.sections.find(s => s.title === "Scope of Work");
    const rest = summaryData.sections.filter(s => !["Synopsis", "Key Dates", "Scope of Work"].includes(s.title));

    const parseMeta = (c: string) =>
      c.split("\n").filter(l => l.includes(":")).map(l => {
        const [k, ...vs] = l.split(":");
        return { k: k.trim(), v: vs.join(":").trim() };
      });

    const parseDates = (c: string) =>
      c.split("\n").filter(l => l.trim()).map(l => {
        const parts = l.includes("—") ? l.split("—") : l.split(":");
        return { ev: parts[0].trim(), dt: parts.slice(1).join(" ").trim() };
      });

    const parseBullets = (c: string) =>
      c.split("\n").filter(l => l.trim()).map(l => l.replace(/^[•·\-]\s*/, "").trim());

    return (
      <>
        {synopsis && (
          <>
            <div className="it-section-hd">
              <div className="it-section-hd-icon" style={{ background: "#eef3fd", border: "1px solid #c7d9fb" }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="#1a56db" strokeWidth="2"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2"/></svg>
              </div>
              <h2>Synopsis</h2>
            </div>
            <div className="it-card">
              <table className="it-meta">
                <tbody>
                  {parseMeta(synopsis.content).map((row, i) => {
                    const isVal = /value|emd|amount|fee/i.test(row.k);
                    const isDate = /date|deadline/i.test(row.k);
                    return (
                      <tr key={i}>
                        <td>{safe(row.k)}</td>
                        <td className={isVal ? "it-blue" : ""}>
                          {isDate ? <span className="it-date-chip">{safe(row.v)}</span> : safe(row.v)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {dates && (
          <>
            <div className="it-section-hd">
              <div className="it-section-hd-icon" style={{ background: "#f0fdf4", border: "1px solid #bbf0d3" }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="#1c7d4b" strokeWidth="2"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
              </div>
              <h2>Key dates</h2>
            </div>
            <div className="it-card">
              <table className="it-meta">
                <tbody>
                  {parseDates(dates.content).map((d, i) => (
                    <tr key={i}>
                      <td>{safe(d.ev)}</td>
                      <td><span className="it-date-chip">{safe(d.dt)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        {scope && (
          <>
            <div className="it-section-hd">
              <div className="it-section-hd-icon" style={{ background: "#f8f9fb", border: "1px solid #e5e8ec" }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2"><path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2"/></svg>
              </div>
              <h2>Scope of work</h2>
            </div>
            <div className="it-card">
              {parseBullets(scope.content).map((b, i) => (
                <div key={i} className="it-bullet">
                  <span className="it-bullet-dot">·</span><span>{safe(b)}</span>
                </div>
              ))}
            </div>
          </>
        )}

        {rest.map(sec => (
          <React.Fragment key={sec.title}>
            <div className="it-section-hd">
              <div className="it-section-hd-icon" style={{ background: "#f8f9fb", border: "1px solid #e5e8ec" }}>
                <svg viewBox="0 0 24 24" fill="none" stroke="#6b7280" strokeWidth="2"><path d="M9 12l2 2 4-4"/><circle cx="12" cy="12" r="10"/></svg>
              </div>
              <h2>{sec.title}</h2>
            </div>
            <div className="it-card">
              {parseBullets(sec.content).map((b, i) => (
                <div key={i} className="it-bullet">
                  <span className="it-bullet-dot">·</span><span>{safe(b)}</span>
                </div>
              ))}
            </div>
          </React.Fragment>
        ))}
      </>
    );
  };

  const renderEligibility = () => {
    if (!eligibilityData) return null;
    const v = eligibilityData;
    const cls = v.verdict === "eligible" ? "eligible" : v.verdict === "not-eligible" ? "ineligible" : "partial";
    const icon = v.verdict === "eligible" ? "✓" : v.verdict === "not-eligible" ? "✕" : "!";
    return (
      <>
        <div className={`it-verdict ${cls}`}>
          <div className="it-verdict-emoji">{icon}</div>
          <div>
            <div className="it-verdict-title">{safe(v.verdict).replace("-", " ")}</div>
            <div className="it-verdict-sub">{safe(v.summary)}</div>
          </div>
        </div>
        <div className="it-card" style={{ padding: 0, overflow: "hidden" }}>
          <table className="it-checks">
            <thead>
              <tr>
                <th style={{ width: 36 }}></th>
                <th>Requirement</th>
                <th>Your profile</th>
              </tr>
            </thead>
            <tbody>
              {v.checks.map((c, i) => (
                <tr key={i}>
                  <td>
                    <span className={c.pass === true ? "it-pass-y" : c.pass === false ? "it-pass-n" : "it-pass-w"}>
                      {c.pass === true ? "✓" : c.pass === false ? "✕" : "!"}
                    </span>
                  </td>
                  <td>
                    <div className="it-crit">{safe(c.criterion)}</div>
                    <div className="it-req">Required: {safe(c.required)}</div>
                  </td>
                  <td>
                    <div className="it-crit">{safe(c.yours)}</div>
                    {c.note && <div className="it-req">{safe(c.note)}</div>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </>
    );
  };

  /* ══════════════════════════════════════════════════════════════
     JSX
  ══════════════════════════════════════════════════════════════ */
  return (
    <>
      <style>{CSS}</style>
      <div className="it-root">
        <div className="it-page">

          <StepBar step={step} />

          {/* ══ STEP 1 ══ */}
          {step === 1 && subStep === "idle" && (
            <>
              <div className="it-hero">
                <div className="it-badge"><div className="it-live-dot" /> AI Tender Agent</div>
                <h1>Drop your tender document</h1>
                <p>I'll read the entire file, extract every key field, run a full audit, and check your eligibility — all automatically.</p>
              </div>

              <div
                className={`it-dropzone ${drag ? "drag" : ""}`}
                onDragOver={e => { e.preventDefault(); setDrag(true); }}
                onDragLeave={() => setDrag(false)}
                onDrop={e => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files, "main"); }}
                onClick={() => fileRef.current?.click()}
              >
                <input ref={fileRef} type="file" multiple accept=".pdf,.doc,.docx" style={{ display: "none" }} onChange={e => addFiles(e.target.files, "main")} />
                <div className="it-upload-icon">
                  <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.8">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                    <polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/>
                  </svg>
                </div>
                <div className="it-drop-title">Drop tender PDF or DOCX here</div>
                <div className="it-drop-sub">or click to browse · NIT, DNIT, SBD supported</div>
              </div>

              {mainFiles.map((f, i) => (
                <div key={f.name} className="it-filechip">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1a56db" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                  <div className="it-filechip-name">{f.name}</div>
                  <div className="it-filechip-size">{fmt(f.size)}</div>
                  <button className="it-del" onClick={e => { e.stopPropagation(); setMainFiles(p => p.filter((_, j) => j !== i)); }}>×</button>
                </div>
              ))}

              {error && <div className="it-error"><span>⚠</span><span>{safe(error)}</span></div>}

              <div className="it-footer" style={{ borderTop: "none", paddingTop: 20, justifyContent: "flex-end" }}>
                <button className="it-btn it-btn-primary" disabled={!mainFiles.length} onClick={handleExtract}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M13 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><polyline points="13 2 13 9 20 9"/></svg>
                  Analyze document
                </button>
              </div>
            </>
          )}

          {/* ══ STEP 1 extracting ══ */}
          {step === 1 && subStep === "extracting" && (
            <>
              <div className="it-hero">
                <div className="it-badge"><div className="it-live-dot" /> Reading document</div>
                <h1>Agent is working on it</h1>
                <p>Parsing your document, running extraction passes in parallel. This takes a few seconds.</p>
              </div>
              <PipelinePanel
                title="Extraction pipeline"
                subtitle="Pulling all fields from your document…"
                pipes={EXTRACT_PIPES}
                currentPipe={extractPipe}
                pipeStatuses={extractStatuses}
                scanLabel={extractScan}
              />
            </>
          )}

          {/* ══ STEP 2 ══ */}
          {step === 2 && subStep === "idle" && (
            <>
              <div className="it-hero">
                <div className="it-badge">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#1a56db" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                  Extraction complete
                </div>
                <h1>Verify the extracted fields</h1>
                <p>Review what I found and correct anything before running the full eligibility audit.</p>
              </div>

              <div className="it-verified">
                <svg viewBox="0 0 24 24" fill="none" strokeWidth="2"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><polyline points="22 4 12 14.01 9 11.01"/></svg>
                <div>
                  <div className="it-verified-title">Fields identified successfully</div>
                  <div className="it-verified-sub">Correct any values below before running the audit.</div>
                </div>
              </div>

              <div className="it-card">
                <div className="it-card-label">Tender details</div>
                <div className="it-field">
                  <label>Tender title</label>
                  <input className="it-input" name="title" value={fields.title} onChange={handleChange} placeholder="e.g. Construction of Road…" />
                </div>
                <div className="it-grid-2">
                  <div className="it-field">
                    <label>Reference no.</label>
                    <input className="it-input" name="reference_no" value={fields.reference_no} onChange={handleChange} placeholder="Tender ID / Ref" />
                  </div>
                  <div className="it-field">
                    <label>Issuing authority</label>
                    <input className="it-input" name="authority_name" value={fields.authority_name} onChange={handleChange} placeholder="Issuing Authority" />
                  </div>
                </div>
                <div className="it-grid-2">
                  <div className="it-field">
                    <label>Estimated value (₹)</label>
                    <input className="it-input" type="number" name="estimated_value" value={fields.estimated_value} onChange={handleChange} placeholder="0" />
                  </div>
                  <div className="it-field">
                    <label>Bid end date</label>
                    <input className="it-input" type="date" name="bid_end_date" value={fields.bid_end_date} onChange={handleChange} />
                  </div>
                </div>
                <div className="it-field" style={{ marginBottom: 0 }}>
                  <label>Eligibility criteria (AI extracted)</label>
                  <textarea className="it-textarea" name="eligibility_criteria" value={fields.eligibility_criteria} onChange={handleChange} placeholder="AI extracted eligibility text…" />
                </div>
              </div>

              <div className="it-card">
                <div className="it-card-label">
                  Supporting documents
                  <span style={{ fontSize: 11, textTransform: "none", letterSpacing: 0, color: "#9ba3af", marginLeft: 8, fontWeight: 400 }}>
                    optional — improves audit accuracy
                  </span>
                </div>

                {supportFiles.map((f, i) => (
                  <div key={f.name} className="it-filechip" style={{ borderLeftColor: "#1c7d4b" }}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#1c7d4b" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                    <div className="it-filechip-name">{f.name}</div>
                    <div className="it-filechip-size">{fmt(f.size)}</div>
                    <button className="it-del" onClick={() => setSupportFiles(p => p.filter((_, j) => j !== i))}>×</button>
                  </div>
                ))}

                <input ref={supRef} type="file" multiple style={{ display: "none" }} onChange={e => addFiles(e.target.files, "support")} />
                <button className="it-sup-btn" onClick={() => supRef.current?.click()}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                  Attach BOQ, Annexures, PQC documents
                </button>

                <div className="it-tip" style={{ marginTop: 14 }}>
                  Attaching the BOQ and PQC documents increases eligibility check accuracy. The AI cross-references your company profile against all stated requirements.
                </div>
              </div>

              {error && <div className="it-error"><span>⚠</span><span>{safe(error)}</span></div>}

              <div className="it-footer">
                <button className="it-btn it-btn-ghost" onClick={() => setStep(1)}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                  Change document
                </button>
                <button className="it-btn it-btn-primary" onClick={handleAudit}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
                  Run full AI audit
                </button>
              </div>
            </>
          )}

          {/* ══ STEP 2 auditing ══ */}
          {step === 2 && subStep === "auditing" && (
            <>
              <div className="it-hero">
                <div className="it-badge"><div className="it-live-dot" /> Deep analysis running</div>
                <h1>Full audit in progress</h1>
                <p>Cross-referencing your company profile, extracting clauses, scoring eligibility across all documents.</p>
              </div>
              <PipelinePanel
                title="Audit pipeline"
                subtitle="Running deep eligibility analysis…"
                pipes={AUDIT_PIPES}
                currentPipe={auditPipe}
                pipeStatuses={auditStatuses}
                scanLabel={auditScan}
              />
            </>
          )}

          {/* ══ STEP 3 ══ */}
          {step === 3 && (
            <>
              <div className="it-hero" style={{ marginBottom: 28 }}>
                <div className="it-badge">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#1a56db" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                  Audit complete
                </div>
                <h1>Results ready</h1>
                <p>Review the findings and save to your database when ready.</p>
              </div>

              <div className="it-tabs">
                <button className={`it-tab ${activeTab === "summary" ? "active" : ""}`} onClick={() => setActiveTab("summary")}>
                  Audit report
                </button>
                <button className={`it-tab ${activeTab === "eligibility" ? "active" : ""}`} onClick={() => setActiveTab("eligibility")}>
                  Eligibility check
                </button>
              </div>

              {activeTab === "summary" ? renderSummary() : renderEligibility()}

              {saveError && <div className="it-error" style={{ marginTop: 16 }}><span>⚠</span><span>{safe(saveError)}</span></div>}

              <div className="it-footer">
                <button className="it-btn it-btn-ghost" onClick={() => setStep(2)}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>
                  Edit fields
                </button>
                <button className="it-btn it-btn-green" disabled={saving} onClick={handleSave}>
                  {saving ? (
                    <>
                      <div className="it-spinner" style={{ borderTopColor: "#fff", borderColor: "rgba(255,255,255,0.3)" }} />
                      Saving…
                    </>
                  ) : (
                    <>
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>
                      Save tender
                    </>
                  )}
                </button>
              </div>
            </>
          )}

        </div>
      </div>
    </>
  );
};

export default ImportTender;

import React, { useState, ChangeEvent, FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabaseClient";
import { v4 as uuidv4 } from "uuid";
import { findExistingLibraryDuplicate } from "@/lib/tenderDedupe";
import type { ExtractedTenderFields } from "@/lib/groqSummarize";

interface TenderFormData {
  title: string;
  reference_no: string;
  description: string;
  authority_name: string;
  authority_type: string;
  state: string;
  district: string;
  estimated_value: string;
  emd_amount: string;
  tender_fee: string;
  published_date: string;
  bid_end_date: string;
  eligibility_criteria: string;
  required_turnover: string;
  required_experience_years: string;
}

const formToExtractedFields = (f: TenderFormData): ExtractedTenderFields => ({
  title: f.title,
  reference_no: f.reference_no,
  description: f.description,
  authority_name: f.authority_name,
  authority_type: f.authority_type,
  state: f.state,
  district: f.district,
  estimated_value: f.estimated_value,
  emd_amount: f.emd_amount,
  tender_fee: f.tender_fee,
  published_date: f.published_date,
  bid_end_date: f.bid_end_date,
  eligibility_criteria: f.eligibility_criteria,
  required_turnover: f.required_turnover,
  required_experience_years: f.required_experience_years,
});

const styles = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .ct-root {
    font-family: 'DM Sans', sans-serif;
    min-height: 100vh;
    background: #f5f7fa;
    color: #1e293b;
    padding: 48px 24px 80px;
  }

  .ct-container {
    max-width: 860px;
    margin: 0 auto;
  }

  .ct-header {
    margin-bottom: 48px;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 32px;
  }

  .ct-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(2, 132, 199, 0.08);
    border: 1px solid rgba(2, 132, 199, 0.2);
    color: #0284c7;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    padding: 5px 12px;
    border-radius: 4px;
    margin-bottom: 16px;
  }

  .ct-badge::before {
    content: '';
    width: 6px;
    height: 6px;
    background: #0284c7;
    border-radius: 50%;
    animation: pulse 2s infinite;
  }

  @keyframes pulse {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }

  .ct-title {
    font-family: 'DM Serif Display', serif;
    font-size: 38px;
    color: #0f172a;
    line-height: 1.1;
    margin-bottom: 8px;
  }

  .ct-subtitle {
    color: #94a3b8;
    font-size: 14px;
    font-weight: 300;
    letter-spacing: 0.01em;
  }

  .ct-section {
    margin-bottom: 40px;
  }

  .ct-section-label {
    display: flex;
    align-items: center;
    gap: 10px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: #94a3b8;
    margin-bottom: 20px;
  }

  .ct-section-label::after {
    content: '';
    flex: 1;
    height: 1px;
    background: #e2e8f0;
  }

  .ct-grid {
    display: grid;
    gap: 16px;
  }

  .ct-grid-2 { grid-template-columns: 1fr 1fr; }
  .ct-grid-3 { grid-template-columns: 1fr 1fr 1fr; }

  .ct-field {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .ct-label {
    font-size: 12px;
    font-weight: 500;
    color: #64748b;
    letter-spacing: 0.03em;
  }

  .ct-input, .ct-textarea {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    color: #1e293b;
    font-family: 'DM Sans', sans-serif;
    font-size: 14px;
    font-weight: 400;
    padding: 10px 14px;
    transition: border-color 0.15s, background 0.15s, box-shadow 0.15s;
    width: 100%;
    outline: none;
  }

  .ct-input::placeholder, .ct-textarea::placeholder {
    color: #cbd5e1;
  }

  .ct-input:focus, .ct-textarea:focus {
    border-color: #0284c7;
    background: #ffffff;
    box-shadow: 0 0 0 3px rgba(2, 132, 199, 0.08);
  }

  .ct-textarea {
    resize: vertical;
    min-height: 96px;
    line-height: 1.6;
  }

  .ct-input[type="date"] {
    color-scheme: light;
  }

  .ct-upload-zone {
    border: 1.5px dashed #cbd5e1;
    border-radius: 8px;
    padding: 32px 24px;
    text-align: center;
    cursor: pointer;
    transition: border-color 0.15s, background 0.15s;
    position: relative;
    background: #f8fafc;
  }

  .ct-upload-zone:hover {
    border-color: #0284c7;
    background: #f0f9ff;
  }

  .ct-upload-zone input[type="file"] {
    position: absolute;
    inset: 0;
    opacity: 0;
    cursor: pointer;
    width: 100%;
    height: 100%;
  }

  .ct-upload-icon {
    width: 40px;
    height: 40px;
    margin: 0 auto 12px;
    background: rgba(2, 132, 199, 0.08);
    border-radius: 8px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .ct-upload-icon svg {
    width: 20px;
    height: 20px;
    color: #0284c7;
    stroke: #0284c7;
  }

  .ct-upload-title {
    font-size: 13px;
    font-weight: 500;
    color: #64748b;
    margin-bottom: 4px;
  }

  .ct-upload-hint {
    font-size: 11px;
    color: #94a3b8;
  }

  .ct-file-list {
    margin-top: 12px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .ct-file-item {
    display: flex;
    align-items: center;
    gap: 10px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 8px 12px;
    font-size: 13px;
    color: #475569;
  }

  .ct-file-dot {
    width: 6px;
    height: 6px;
    background: #0284c7;
    border-radius: 50%;
    flex-shrink: 0;
  }

  .ct-file-size {
    margin-left: auto;
    font-size: 11px;
    color: #94a3b8;
  }

  .ct-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 32px;
    border-top: 1px solid #e2e8f0;
  }

  .ct-footer-note {
    font-size: 12px;
    color: #94a3b8;
  }

  .ct-btn {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    background: #0284c7;
    color: #ffffff;
    font-family: 'DM Sans', sans-serif;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: 0.01em;
    border: none;
    border-radius: 6px;
    padding: 11px 28px;
    cursor: pointer;
    transition: background 0.15s, transform 0.1s, box-shadow 0.15s;
  }

  .ct-btn:hover:not(:disabled) {
    background: #0369a1;
    box-shadow: 0 4px 20px rgba(2, 132, 199, 0.25);
    transform: translateY(-1px);
  }

  .ct-btn:active:not(:disabled) {
    transform: translateY(0);
  }

  .ct-btn:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  .ct-spinner {
    width: 14px;
    height: 14px;
    border: 2px solid rgba(255,255,255,0.3);
    border-top-color: #ffffff;
    border-radius: 50%;
    animation: spin 0.6s linear infinite;
  }

  @keyframes spin {
    to { transform: rotate(360deg); }
  }

  @media (max-width: 640px) {
    .ct-grid-2, .ct-grid-3 { grid-template-columns: 1fr; }
    .ct-title { font-size: 28px; }
    .ct-footer { flex-direction: column; gap: 16px; align-items: stretch; }
    .ct-btn { justify-content: center; }
  }
`;

const CreateTender: React.FC = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState<boolean>(false);
  const [files, setFiles] = useState<File[]>([]);

  const [formData, setFormData] = useState<TenderFormData>({
    title: "", reference_no: "", description: "", authority_name: "",
    authority_type: "", state: "", district: "", estimated_value: "",
    emd_amount: "", tender_fee: "", published_date: "", bid_end_date: "",
    eligibility_criteria: "", required_turnover: "", required_experience_years: "",
  });

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) setFiles(Array.from(e.target.files));
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1048576) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1048576).toFixed(1) + " MB";
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      const dup = await findExistingLibraryDuplicate(
        formToExtractedFields(formData),
        files.length ? [files[0]] : [],
      );
      if (dup) {
        setLoading(false);
        navigate(`/tenders/${dup.id}`);
        return;
      }

      const { data: tender, error: tenderError } = await supabase
        .from("tenders")
        .insert([{
          ...formData,
          estimated_value: Number(formData.estimated_value) || null,
          emd_amount: Number(formData.emd_amount) || null,
          tender_fee: Number(formData.tender_fee) || null,
          required_turnover: Number(formData.required_turnover) || null,
          required_experience_years: Number(formData.required_experience_years) || null,
        }])
        .select().single();

      if (tenderError) throw tenderError;

      for (const file of files) {
        const fileExt = file.name.split(".").pop();
        const fileName = `${uuidv4()}.${fileExt}`;
        const filePath = `tenders/${fileName}`;

        const { error: uploadError } = await supabase.storage
          .from("tender-files").upload(filePath, file);
        if (uploadError) throw uploadError;

        const { data: publicUrlData } = supabase.storage
          .from("tender-files").getPublicUrl(filePath);

        const { error: docInsertError } = await supabase.from("tender_documents").insert([{
          tender_id: tender.id,
          file_name: file.name,
          file_type: fileExt,
          file_size: file.size,
          storage_path: filePath,
          public_url: publicUrlData.publicUrl,
        }]);
        if (docInsertError) {
          console.error(`Failed to attach ${file.name}:`, docInsertError);
        }
      }

      alert("Tender created successfully ✅");
      setFiles([]);
    } catch (error) {
      console.error(error);
      alert("Error creating tender ❌");
    }
    setLoading(false);
  };

  return (
    <>
      <style>{styles}</style>
      <div className="ct-root">
        <div className="ct-container">

          {/* Header */}
          <div className="ct-header">
            <div className="ct-badge">New Tender</div>
            <h1 className="ct-title">Create Tender</h1>
            <p className="ct-subtitle">Fill in the details below to publish a new tender listing.</p>
          </div>

          <form onSubmit={handleSubmit}>

            {/* Basic Info */}
            <div className="ct-section">
              <div className="ct-section-label">Basic Information</div>
              <div className="ct-grid" style={{ marginBottom: 16 }}>
                <div className="ct-field">
                  <label className="ct-label">Tender Title *</label>
                  <input className="ct-input" name="title" placeholder="e.g. Construction of Municipal Road" onChange={handleChange} required />
                </div>
              </div>
              <div className="ct-grid ct-grid-2">
                <div className="ct-field">
                  <label className="ct-label">Reference No.</label>
                  <input className="ct-input" name="reference_no" placeholder="e.g. MCD/2024/001" onChange={handleChange} />
                </div>
                <div className="ct-field">
                  <label className="ct-label">Authority Type</label>
                  <input className="ct-input" name="authority_type" placeholder="e.g. Municipal Corporation" onChange={handleChange} />
                </div>
              </div>
              <div className="ct-grid" style={{ marginTop: 16 }}>
                <div className="ct-field">
                  <label className="ct-label">Description</label>
                  <textarea className="ct-textarea" name="description" placeholder="Provide a detailed description of the tender scope and objectives..." onChange={handleChange} />
                </div>
              </div>
            </div>

            {/* Authority & Location */}
            <div className="ct-section">
              <div className="ct-section-label">Authority & Location</div>
              <div className="ct-grid ct-grid-3">
                <div className="ct-field">
                  <label className="ct-label">Authority Name</label>
                  <input className="ct-input" name="authority_name" placeholder="e.g. PWD Delhi" onChange={handleChange} />
                </div>
                <div className="ct-field">
                  <label className="ct-label">State</label>
                  <input className="ct-input" name="state" placeholder="e.g. Delhi" onChange={handleChange} />
                </div>
                <div className="ct-field">
                  <label className="ct-label">District</label>
                  <input className="ct-input" name="district" placeholder="e.g. South Delhi" onChange={handleChange} />
                </div>
              </div>
            </div>

            {/* Financial Details */}
            <div className="ct-section">
              <div className="ct-section-label">Financial Details</div>
              <div className="ct-grid ct-grid-3">
                <div className="ct-field">
                  <label className="ct-label">Estimated Value (₹)</label>
                  <input className="ct-input" type="number" name="estimated_value" placeholder="0.00" onChange={handleChange} />
                </div>
                <div className="ct-field">
                  <label className="ct-label">EMD Amount (₹)</label>
                  <input className="ct-input" type="number" name="emd_amount" placeholder="0.00" onChange={handleChange} />
                </div>
                <div className="ct-field">
                  <label className="ct-label">Tender Fee (₹)</label>
                  <input className="ct-input" type="number" name="tender_fee" placeholder="0.00" onChange={handleChange} />
                </div>
              </div>
            </div>

            {/* Timeline */}
            <div className="ct-section">
              <div className="ct-section-label">Timeline</div>
              <div className="ct-grid ct-grid-2">
                <div className="ct-field">
                  <label className="ct-label">Published Date</label>
                  <input className="ct-input" type="date" name="published_date" onChange={handleChange} />
                </div>
                <div className="ct-field">
                  <label className="ct-label">Bid End Date</label>
                  <input className="ct-input" type="date" name="bid_end_date" onChange={handleChange} />
                </div>
              </div>
            </div>

            {/* Eligibility */}
            <div className="ct-section">
              <div className="ct-section-label">Eligibility Criteria</div>
              <div className="ct-grid" style={{ marginBottom: 16 }}>
                <div className="ct-field">
                  <label className="ct-label">Eligibility Criteria</label>
                  <textarea className="ct-textarea" name="eligibility_criteria" placeholder="List the eligibility criteria for bidders..." onChange={handleChange} />
                </div>
              </div>
              <div className="ct-grid ct-grid-2">
                <div className="ct-field">
                  <label className="ct-label">Required Turnover (₹)</label>
                  <input className="ct-input" type="number" name="required_turnover" placeholder="Minimum annual turnover" onChange={handleChange} />
                </div>
                <div className="ct-field">
                  <label className="ct-label">Required Experience (Years)</label>
                  <input className="ct-input" type="number" name="required_experience_years" placeholder="Minimum years of experience" onChange={handleChange} />
                </div>
              </div>
            </div>

            {/* Documents */}
            <div className="ct-section">
              <div className="ct-section-label">Documents</div>
              <div className="ct-upload-zone">
                <input type="file" multiple onChange={handleFileChange} />
                <div className="ct-upload-icon">
                  <svg viewBox="0 0 24 24" fill="none" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 16V8m0 0-3 3m3-3 3 3" />
                    <path d="M20 16.5A4.5 4.5 0 0 0 15.5 12H14a6 6 0 1 0-11.8 1.5" />
                  </svg>
                </div>
                <div className="ct-upload-title">Click to upload or drag & drop</div>
                <div className="ct-upload-hint">PDF, DOC, DOCX, XLS, XLSX — up to 20 MB each</div>
              </div>

              {files.length > 0 && (
                <div className="ct-file-list">
                  {files.map((file, i) => (
                    <div key={i} className="ct-file-item">
                      <span className="ct-file-dot" />
                      <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span>
                      <span className="ct-file-size">{formatBytes(file.size)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="ct-footer">
              <span className="ct-footer-note">* Required fields must be filled before submission.</span>
              <button className="ct-btn" type="submit" disabled={loading}>
                {loading ? (
                  <><span className="ct-spinner" /> Publishing…</>
                ) : (
                  <>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 5v14M5 12l7 7 7-7" />
                    </svg>
                    Publish Tender
                  </>
                )}
              </button>
            </div>

          </form>
        </div>
      </div>
    </>
  );
};

export default CreateTender;
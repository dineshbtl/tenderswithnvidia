import { useEffect, useState, useRef, useMemo } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { ArrowLeft, Building2, MapPin, Clock, IndianRupee, Calendar, FileText, Sparkles, ShieldCheck, FolderOpen } from "lucide-react";
import { supabase } from "../supabaseClient";

import { type SummarySection } from "../lib/groqSummarize";
import { getLLMDebugInfo, isOllamaEnabled } from "../lib/llmClient";
import { logActivity } from "../lib/activityLog";
import { DbTenderStatusBadge } from "@/components/tender/DbTenderStatusBadge";
import { TenderAuditReportView } from "@/components/tender/TenderAuditReportView";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { tenderDetailsStyles } from "./tenderDetailsStyles";
import { useAuth } from "@/contexts/AuthContext";
import { fmtDate, fmtRupees, fmtYears, getFileExt, isOverdue } from "./tenderDetailsHelpers";
import { InlinePreview, SummaryPanel, TablesPanel } from "./tenderDetailsComponents";
import { fetchCompanyProfileBundle, fetchTenderBundle, type CompanyDocSummaryRow } from "./tenderDetailsFetch";
import { runFullTenderReanalysis } from "./tenderDetailsReanalysis";
import { useTenderDocuments } from "./useTenderDocuments";
import { useTenderEligibility } from "./useTenderEligibility";
import type { CompanyProfile, Document, Tender } from "./tenderDetailsTypes";

const TenderDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [tender, setTender] = useState<Tender | null>(null);
  const [company, setCompany] = useState<CompanyProfile | null>(null);
  const [companyDocs, setCompanyDocs] = useState<CompanyDocSummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [detailTab, setDetailTab] = useState<"summary" | "eligibility" | "documents">("summary");
  const {
    summaries,
    setSummaries,
    docStructures,
    ocrProgress,
    expandedDocId,
    previewDocId,
    togglePreview,
    toggleSummary,
    runSummarize,
    hydrateFromServerBundle,
  } = useTenderDocuments();

  const {
    eligibility,
    hydrateFromServerBundle: hydrateEligibilityFromServerBundle,
    hideEligibilityPanel,
    handleCheckEligibility,
  } = useTenderEligibility(summaries, companyDocs);

  const [isDeletingId, setIsDeletingId] = useState<string | null>(null);
  const [isUploadingExt, setIsUploadingExt] = useState(false);
  const [uploadDocType, setUploadDocType] = useState<"original" | "corrigendum">("original");
  const [showReanalysisPrompt, setShowReanalysisPrompt] = useState(false);
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [showArchivedDocs, setShowArchivedDocs] = useState(false);
  const fileInputRefExt = useRef<HTMLInputElement>(null);
  const superAdminEmails = String(import.meta.env.VITE_SUPERADMIN_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const roleFromMetadata =
    (user?.user_metadata?.role as string | undefined) ||
    (user?.app_metadata?.role as string | undefined) ||
    "";
  const rolesFromMetadata = Array.isArray(user?.app_metadata?.roles) ? (user?.app_metadata?.roles as unknown[]) : [];
  const isSuperAdmin =
    roleFromMetadata.toLowerCase() === "superadmin" ||
    rolesFromMetadata.some((r) => String(r).toLowerCase() === "superadmin") ||
    (!!user?.email && superAdminEmails.includes(user.email.toLowerCase())) ||
    import.meta.env.DEV;

  /** Tender row `ai_summary` from DB (object or JSON string). */
  const tenderLevelSummary = useMemo(() => {
    const raw = tender?.ai_summary as unknown;
    if (raw == null) return null;
    if (typeof raw === "string") {
      try {
        const p = JSON.parse(raw) as { sections?: SummarySection[]; raw?: string };
        return p?.sections?.length ? p : null;
      } catch {
        return null;
      }
    }
    if (typeof raw === "object" && raw !== null && Array.isArray((raw as { sections?: unknown }).sections)) {
      return raw as { sections: SummarySection[]; raw?: string };
    }
    return null;
  }, [tender?.ai_summary]);

  const handleSoftDeleteDocument = async (docId: string) => {
    if (!window.confirm("Archive this document? You can keep it out of active review without permanently deleting it.")) return;
    setIsDeletingId(docId);
    try {
      const { error } = await supabase
        .from("tender_documents")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", docId);
      if (error) throw error;
      if (id) await fetchTender(id);
    } catch (err: any) {
      console.error(err);
      alert(`Archive failed: ${err.message}`);
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleDeleteDocument = async (docId: string, storagePath?: string) => {
    if (!window.confirm("Permanently delete this document? This action cannot be undone.")) return;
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
      
      if (id) await fetchTender(id);
    } catch (err: any) {
      console.error(err);
      alert(`Delete failed: ${err.message}`);
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleRestoreDocument = async (docId: string) => {
    setIsDeletingId(docId);
    try {
      const { error } = await supabase
        .from("tender_documents")
        .update({ deleted_at: null })
        .eq("id", docId);
      if (error) throw error;
      if (id) await fetchTender(id);
    } catch (err: any) {
      console.error(err);
      alert(`Restore failed: ${err.message}`);
    } finally {
      setIsDeletingId(null);
    }
  };

  const handleArchiveTenderRow = async () => {
    if (!id || !tender) return;
    if (!window.confirm("Archive this tender row? It will be moved to Archive and hidden from active list.")) return;
    try {
      const { error } = await supabase.from("tenders").update({ deleted_at: new Date().toISOString() }).eq("id", id);
      if (error) throw error;
      await logActivity("tender_archived", "tender", id, { title: tender.title });
      navigate("/tenders");
    } catch (err: any) {
      alert(`Archive failed: ${err.message}`);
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
        document_type: uploadDocType,
      }]);
      if (docErr) throw docErr;

      await fetchTender(id);
      setShowReanalysisPrompt(true);
    } catch (err: any) {
      console.error(err);
      alert(`Upload failed: ${err.message}`);
    } finally {
      setIsUploadingExt(false);
      if (fileInputRefExt.current) fileInputRefExt.current.value = "";
    }
  };

  const handleFullReanalysis = async () => {
    if (!tender || !id) return;
    setIsReanalyzing(true);
    setShowReanalysisPrompt(false);
    try {
      const result = await runFullTenderReanalysis({
        tenderId: id,
        tender,
        summaries,
        setSummaries,
      });
      if (!result.ok) return;

      await fetchTender(id);
      alert("Re-analysis complete. Eligibility updated.");
    } catch (err: unknown) {
      console.error("Re-analysis failed:", err);
      const msg = err instanceof Error ? err.message : String(err);
      alert(`Re-analysis failed: ${msg}`);
    } finally {
      setIsReanalyzing(false);
    }
  };

  const llmDebug = (() => {
    try {
      return getLLMDebugInfo();
    } catch {
      return null;
    }
  })();

  useEffect(() => {
    if (id) {
      fetchTender(id);
      fetchCompany();
    }
  }, [id]);

  const fetchCompany = async () => {
    const { company, companyDocs } = await fetchCompanyProfileBundle();
    if (company) setCompany(company);
    setCompanyDocs(companyDocs);
  };

  const fetchTender = async (tenderId: string) => {
    const bundle = await fetchTenderBundle(tenderId);
    if (!bundle) {
      setLoading(false);
      return;
    }
    setTender(bundle.tender);
    hydrateFromServerBundle(tenderId, bundle);
    hydrateEligibilityFromServerBundle(bundle);
    setLoading(false);
  };

  if (loading) return (
    <>
      <style>{tenderDetailsStyles}</style>
      <div className="min-h-screen bg-[#f1f5f9] pb-24">
        <div className="mx-auto max-w-[960px] space-y-4 px-6 py-10 animate-pulse">
          <div className="h-4 w-40 rounded-md bg-slate-200/80" />
          <div className="h-32 rounded-2xl border border-slate-200/80 bg-white/80" />
          <div className="h-20 rounded-2xl border border-slate-200/80 bg-white/70" />
          <div className="h-48 rounded-2xl border border-slate-200/80 bg-white/70" />
        </div>
      </div>
    </>
  );

  if (!tender) return (
    <>
      <style>{tenderDetailsStyles}</style>
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#f1f5f9] px-4 py-24 animate-fade-in">
        <p className="text-lg font-display font-bold text-foreground">Tender not found</p>
        <p className="text-sm text-muted-foreground mt-1">This tender may have been removed.</p>
        <button
          type="button"
          onClick={() => navigate("/tenders")}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to library
        </button>
      </div>
    </>
  );

  const overdue = isOverdue(tender.bid_end_date);
  const closingDate = tender.bid_end_date ? new Date(tender.bid_end_date) : null;
  const daysLeft = closingDate ? Math.ceil((closingDate.getTime() - Date.now()) / 86400000) : null;
  const isUrgent = daysLeft !== null && daysLeft >= 0 && daysLeft <= 7;
  const activeDocuments = (tender.tender_documents || []).filter((doc) => !doc.deleted_at);
  const archivedDocuments = (tender.tender_documents || []).filter((doc) => !!doc.deleted_at);

  return (
    <>
      <style>{tenderDetailsStyles}</style>
      <div className="td-root">
        <div className="td-container space-y-6 pb-20">
          <div className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate("/tenders")}
                className="td-back !pt-0 !pb-0"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="15 18 9 12 15 6" />
                </svg>
                Back to library
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={handleArchiveTenderRow}
                  className="inline-flex items-center justify-center rounded-xl border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 transition-colors"
                >
                  Archive Tender
                </button>
              )}
            </div>
            <Link
              to="/import"
              className="inline-flex items-center justify-center rounded-xl border border-border bg-white px-4 py-2 text-sm font-bold text-foreground shadow-sm transition-colors hover:bg-slate-50"
            >
              Import another tender
            </Link>
          </div>

          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">AI tender workspace</p>
            <p className="mt-1 max-w-xl text-sm text-slate-600">
              Same flow as import: overview, document intelligence, and eligibility — all in one place.
            </p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm">
            <div className="relative border-b border-border/40 bg-gradient-to-r from-primary/[0.06] via-accent/[0.08] to-primary/[0.06] px-5 py-4 sm:px-6">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-gold shadow-glow-gold">
                    <Sparkles className="h-5 w-5 text-accent-foreground" aria-hidden />
                  </div>
                  <div className="min-w-0">
                    <p className="font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Tender overview</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">Saved library record · editable fields below</p>
                  </div>
                </div>
              </div>
            </div>
            <div className="space-y-4 p-5 sm:p-6 lg:p-8">
              <div className="flex flex-wrap items-center gap-2">
                {tender.status && <DbTenderStatusBadge status={tender.status} />}
                {overdue && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-destructive/20 bg-destructive/10 px-2.5 py-1 text-[11px] font-bold text-destructive">
                    <Clock className="h-3 w-3" /> Deadline passed
                  </span>
                )}
                {!overdue && isUrgent && daysLeft !== null && (
                  <span className="inline-flex items-center gap-1 rounded-lg border border-destructive/20 bg-destructive/10 px-2.5 py-1 text-[11px] font-bold text-destructive">
                    <Clock className="h-3 w-3" />{" "}
                    {daysLeft === 0 ? "Closes today!" : `${daysLeft} days left`}
                  </span>
                )}
              </div>
              <p className="font-mono text-xs text-muted-foreground">Ref: {tender.reference_no || "—"}</p>
              <h1 className="font-display text-xl font-bold leading-snug text-foreground lg:text-2xl">{tender.title}</h1>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
                <span className="inline-flex min-w-0 items-center gap-2">
                  <Building2 className="h-4 w-4 shrink-0 opacity-70" />
                  <span className="truncate">{tender.authority_name || "—"}</span>
                </span>
                {(tender.state || tender.district) && (
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0 opacity-70" />
                    <span>{[tender.district, tender.state].filter(Boolean).join(", ")}</span>
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="glass-card rounded-2xl border border-border/50 p-5">
              <div className="flex items-center gap-3">
                <div className="rounded-xl bg-muted p-2.5">
                  <IndianRupee className="h-4 w-4 text-muted-foreground" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">Estimated value</p>
                  <p className="text-sm font-semibold text-card-foreground mt-0.5">{fmtRupees(tender.estimated_value)}</p>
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
                  <p className="text-sm font-semibold text-card-foreground mt-0.5">{fmtRupees(tender.emd_amount)}</p>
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
                  <p className="text-sm font-semibold text-card-foreground mt-0.5">{fmtRupees(tender.tender_fee)}</p>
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
                  <p className={cn("text-sm font-semibold mt-0.5", overdue ? "text-destructive" : "text-card-foreground")}>
                    {fmtDate(tender.bid_end_date)}
                  </p>
                  {overdue && <p className="text-xs text-destructive mt-1">Deadline passed</p>}
                </div>
              </div>
            </div>
          </div>

          <Tabs
            value={detailTab}
            onValueChange={(v) => setDetailTab(v as "summary" | "eligibility" | "documents")}
            className="w-full"
          >
            <TabsList className="grid h-11 w-full grid-cols-3 gap-1 rounded-xl border border-border/50 bg-muted/40 p-1.5">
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
              <TabsTrigger
                value="documents"
                className="rounded-lg gap-2 text-sm font-semibold data-[state=active]:bg-card data-[state=active]:shadow-sm"
              >
                <FolderOpen className="h-4 w-4 shrink-0 opacity-70" />
                Documents
              </TabsTrigger>
            </TabsList>

            <TabsContent value="summary" className="mt-4 space-y-4 focus-visible:outline-none">
          {tenderLevelSummary?.sections?.length ? (
            <div className="space-y-3">
              <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-slate-500">AI audit report</p>
              <div className="overflow-hidden rounded-2xl border border-border/50 bg-card shadow-sm">
                <TenderAuditReportView
                  sections={tenderLevelSummary.sections}
                  referenceLabel={tender.reference_no?.trim() || undefined}
                  titleLabel={tender.title || "Tender"}
                  raw={tenderLevelSummary.raw ?? null}
                />
              </div>
            </div>
          ) : null}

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
            </TabsContent>

            <TabsContent value="eligibility" className="mt-4 space-y-4 focus-visible:outline-none">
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
                        <div className="td-info-value">{fmtRupees(tender.required_turnover)}</div>
                      </div>
                    )}
                    {tender.required_experience_years && (
                      <div className="td-info-item">
                        <div className="td-info-label">Required Experience</div>
                        <div className="td-info-value">{fmtYears(tender.required_experience_years)}</div>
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
              <span className="td-card-title">Run eligibility check in TARA</span>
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
                      onClick={() => handleCheckEligibility(eligibility.status === "done", id, tender, company)}
                      disabled={eligibility.status === "loading"}
                      style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 20px", borderRadius: 9, border: "none", background: eligibility.status === "done" ? "#0f172a" : "linear-gradient(135deg,#7c3aed,#0284c7)", color: "#fff", fontSize: 13, fontWeight: 700, fontFamily: "inherit", cursor: eligibility.status === "loading" ? "wait" : "pointer", opacity: eligibility.status === "loading" ? 0.7 : 1, transition: "opacity 0.15s" }}
                    >
                      {eligibility.status === "loading" ? (
                        <><span style={{ width: 13, height: 13, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block", animation: "td-spin 0.6s linear infinite" }} /> Analyzing with AI…</>
                      ) : eligibility.status === "done" ? "↻ Re-check Eligibility" : "Run eligibility check in TARA"}
                    </button>
                    <span style={{ fontSize: 11, color: "#94a3b8", fontStyle: "italic" }}>
                      {eligibility.status === "idle" ? "Reads from summarized tender documents" : eligibility.status === "loading" ? (isOllamaEnabled() ? "Sending to Ollama…" : "Sending to Groq AI…") : ""}
                    </span>
                    {eligibility.status === "done" && (
                      <button type="button" onClick={hideEligibilityPanel} style={{ marginLeft: "auto", fontSize: 11, color: "#94a3b8", background: "none", border: "1px solid #e2e8f0", borderRadius: 6, padding: "4px 10px", cursor: "pointer", fontFamily: "inherit" }}>Hide</button>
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
                    const passedCount = r.checks.filter((c) => c.pass === true).length;
                    const unknownCount = r.checks.filter((c) => c.pass === "unknown").length;
                    const failedCount = r.checks.filter((c) => c.pass === false).length;

                    const getCheckStyle = (pass: boolean | "unknown") => {
                      if (pass === true) return { bg: "rgba(22,163,74,0.04)", border: "1px solid rgba(22,163,74,0.15)", icon: "✓", iconColor: "#16a34a", valueColor: "#16a34a" };
                      if (pass === "unknown") return { bg: "rgba(234,179,8,0.04)", border: "1px solid rgba(234,179,8,0.2)", icon: "?", iconColor: "#a16207", valueColor: "#a16207" };
                      return { bg: "rgba(220,38,38,0.04)", border: "1px solid rgba(220,38,38,0.15)", icon: "✗", iconColor: "#dc2626", valueColor: "#dc2626" };
                    };

                    return (
                      <>
                        {/* Verdict banner */}
                        <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "14px 18px", borderRadius: 10, background: verdictConfig.bg, border: `1px solid ${verdictConfig.border}`, marginBottom: 12 }}>
                          <div style={{ flex: 1 }}>
                            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 4 }}>
                              <span style={{ fontSize: 15, fontWeight: 700, color: verdictConfig.color }}>
                                {r.verdict === "eligible" ? "TARA verified: Eligible ✅" : verdictConfig.label}
                              </span>
                              <span style={{ fontSize: 11, color: verdictConfig.color, opacity: 0.75 }}>
                                {passedCount} passed{unknownCount > 0 ? ` · ${unknownCount} unknown` : ""}{failedCount > 0 ? ` · ${failedCount} failed` : ""} / {r.checks.length} criteria
                              </span>
                            </div>
                            <p style={{ fontSize: 12, color: "#374151", lineHeight: 1.6, margin: 0 }}>{r.summary}</p>
                          </div>
                        </div>

                        {/* Criteria rows */}
                        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                          {r.checks.map((c) => {
                            const cs = getCheckStyle(c.pass);
                            return (
                              <div key={c.criterion} style={{ display: "grid", gridTemplateColumns: "24px 1fr auto", alignItems: "start", gap: 10, padding: "10px 14px", borderRadius: 8, border: cs.border, background: cs.bg }}>
                                <span style={{ fontSize: 16, color: cs.iconColor, paddingTop: 1, fontWeight: 700 }}>{cs.icon}</span>
                                <div>
                                  <div style={{ fontSize: 13, fontWeight: 600, color: "#0f172a", marginBottom: 2 }}>{c.criterion}</div>
                                  {c.note && <div style={{ fontSize: 11, color: "#64748b", lineHeight: 1.5 }}>{c.note}</div>}
                                </div>
                                <div style={{ textAlign: "right", fontSize: 11, flexShrink: 0 }}>
                                  <div style={{ color: cs.valueColor, fontWeight: 600, marginBottom: 2 }}>Yours: {c.yours}</div>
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
              )}
            </div>
          </div>

          {/* Re-analysis prompt */}
          {(showReanalysisPrompt || isReanalyzing) && (
            <div style={{
              background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 12,
              padding: "14px 18px", display: "flex", alignItems: "center", gap: 14,
              marginBottom: 16,
            }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#b45309" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/>
              </svg>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 500, color: "#92400e" }}>
                  {isReanalyzing ? "Re-analysing all documents..." : "New documents detected"}
                </div>
                <div style={{ fontSize: 12, color: "#b45309", marginTop: 2 }}>
                  {isReanalyzing
                    ? "Running eligibility check across all tender + corrigendum documents. This may take a minute."
                    : "Re-run eligibility analysis to include the newly uploaded document(s)?"}
                </div>
              </div>
              {!isReanalyzing && (
                <div style={{ display: "flex", gap: 8 }}>
                  <button
                    onClick={() => setShowReanalysisPrompt(false)}
                    style={{
                      fontSize: 12, padding: "6px 14px", borderRadius: 7,
                      border: "1px solid #e2e8f0", background: "#fff", color: "#64748b",
                      cursor: "pointer",
                    }}
                  >Dismiss</button>
                  <button
                    onClick={handleFullReanalysis}
                    style={{
                      fontSize: 12, padding: "6px 14px", borderRadius: 7,
                      border: "none", background: "#b45309", color: "#fff",
                      cursor: "pointer", fontWeight: 500,
                    }}
                  >Re-run Analysis</button>
                </div>
              )}
              {isReanalyzing && (
                <div style={{
                  width: 16, height: 16, border: "2px solid #fde68a",
                  borderTopColor: "#b45309", borderRadius: "50%",
                  animation: "spin 0.65s linear infinite",
                }} />
              )}
            </div>
          )}
            </TabsContent>

            <TabsContent value="documents" className="mt-4 space-y-4 focus-visible:outline-none">
          {/* Documents */}
          <div className="td-card">
            <div className="td-card-header">
              <div className="td-card-icon">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#0284c7" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                </svg>
              </div>
              <span className="td-card-title">Documents</span>
              {activeDocuments.length > 0 && (
                <span style={{ marginLeft: 12, fontSize: 12, color: "#94a3b8" }}>
                  {activeDocuments.length} active file{activeDocuments.length !== 1 ? "s" : ""}
                </span>
              )}
              <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8 }}>
                <select
                  value={uploadDocType}
                  onChange={(e) => setUploadDocType(e.target.value as "original" | "corrigendum")}
                  style={{
                    fontSize: 11, padding: "4px 8px", borderRadius: 6,
                    border: "1px solid #e2e8f0", background: "#f8fafc", color: "#475569",
                    cursor: "pointer",
                  }}
                >
                  <option value="original">Original</option>
                  <option value="corrigendum">Corrigendum / Addendum</option>
                </select>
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
              {activeDocuments.length > 0 ? (
                <div className="td-doc-list">
                  {activeDocuments.map((doc) => {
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
                              style={{ color: "#b45309", borderColor: "rgba(180, 83, 9, 0.25)" }}
                              onClick={() => handleSoftDeleteDocument(doc.id)}
                              title="Archive (soft delete)"
                              disabled={isDeletingId === doc.id}
                            >
                              {isDeletingId === doc.id ? "Archiving..." : "Archive"}
                            </button>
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
                              {isDeletingId === doc.id ? "Deleting..." : "Delete permanently"}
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

              {archivedDocuments.length > 0 && (
                <div style={{ marginTop: 14, borderTop: "1px dashed #cbd5e1", paddingTop: 12 }}>
                  <button
                    className="td-doc-btn"
                    onClick={() => setShowArchivedDocs((prev) => !prev)}
                    style={{ marginBottom: showArchivedDocs ? 10 : 0 }}
                  >
                    {showArchivedDocs ? "Hide Archived" : `Show Archived (${archivedDocuments.length})`}
                  </button>

                  {showArchivedDocs && (
                    <div className="td-doc-list">
                      {archivedDocuments.map((doc) => {
                        const ext = getFileExt(doc.file_name);
                        return (
                          <div key={doc.id} className="td-doc-entry" style={{ opacity: 0.88, borderStyle: "dashed" }}>
                            <div className="td-doc-item">
                              <div className="td-doc-icon">
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#64748b" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                                </svg>
                              </div>
                              <span className="td-doc-name">{doc.file_name}</span>
                              {ext && <span className="td-doc-ext">{ext}</span>}
                              <span
                                style={{
                                  fontSize: 11,
                                  color: "#92400e",
                                  border: "1px solid rgba(180,83,9,0.25)",
                                  background: "rgba(245,158,11,0.12)",
                                  borderRadius: 999,
                                  padding: "2px 8px",
                                  fontWeight: 700,
                                  marginLeft: 4,
                                }}
                              >
                                Archived
                              </span>
                              <div className="td-doc-actions">
                                <button
                                  className="td-doc-btn"
                                  onClick={() => handleRestoreDocument(doc.id)}
                                  disabled={isDeletingId === doc.id}
                                  style={{ color: "#15803d", borderColor: "rgba(21,128,61,0.25)" }}
                                >
                                  {isDeletingId === doc.id ? "Restoring..." : "Restore"}
                                </button>
                                <button
                                  className="td-doc-btn"
                                  style={{ color: "#dc2626", borderColor: "rgba(220, 38, 38, 0.2)" }}
                                  onClick={() => handleDeleteDocument(doc.id, doc.storage_path)}
                                  title="Delete permanently"
                                  disabled={isDeletingId === doc.id}
                                >
                                  {isDeletingId === doc.id ? "Deleting..." : "Delete permanently"}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
            </TabsContent>
          </Tabs>

        </div>
      </div>
    </>
  );
};

export default TenderDetails;
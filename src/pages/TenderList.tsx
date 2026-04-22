import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../supabaseClient";
import {
  FileText,
  AlertTriangle,
  CheckCircle,
  Clock,
  Search,
  SlidersHorizontal,
  X,
  Sparkles,
} from "lucide-react";
import { StatCard } from "@/components/tender/StatCard";
import { SavedTendersTable, type SavedTenderRow } from "@/components/tender/SavedTendersTable";
import { useAuth } from "@/contexts/AuthContext";
import { logActivity } from "@/lib/activityLog";

const TenderList = () => {
  const { user } = useAuth();
  const [tenders, setTenders] = useState<SavedTenderRow[]>([]);
  const [archiveActivity, setArchiveActivity] = useState<Array<{ id: string; action: string; created_at: string; metadata: Record<string, unknown> | null; entity_id: string | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [viewMode, setViewMode] = useState<"active" | "archive">("active");
  const [deletingTenderIds, setDeletingTenderIds] = useState<Set<string>>(new Set());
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

  useEffect(() => {
    fetchTenders();
  }, [viewMode, isSuperAdmin]);

  const fetchTenders = async () => {
    setLoading(true);
    let data: SavedTenderRow[] | null = null;
    let error: { message: string } | null = null;
    const baseCols = "id, title, reference_no, authority_name, bid_end_date, status, created_at, deleted_at";

    try {
      let query = supabase.from("tenders").select(baseCols).order("created_at", { ascending: false });
      query = viewMode === "archive" ? query.not("deleted_at", "is", null) : query.is("deleted_at", null);
      const res = await query;
      data = res.data as SavedTenderRow[] | null;
      error = res.error ? { message: res.error.message } : null;
    } catch (e: any) {
      error = { message: e?.message || "Failed to load tenders" };
    }

    // Backward-compatible fallback if `deleted_at` column is not applied yet.
    if (error?.message?.toLowerCase().includes("deleted_at")) {
      const fallback = await supabase
        .from("tenders")
        .select("id, title, reference_no, authority_name, bid_end_date, status, created_at")
        .order("created_at", { ascending: false });
      data = (fallback.data || []) as SavedTenderRow[];
      error = fallback.error ? { message: fallback.error.message } : null;
    }

    if (error) console.error(error);
    else setTenders(data || []);

    if (viewMode === "archive" && isSuperAdmin) {
      const { data: logs } = await supabase
        .from("activity_log")
        .select("id, action, created_at, metadata, entity_id")
        .eq("entity_type", "tender")
        .in("action", ["tender_archived", "tender_restored"])
        .order("created_at", { ascending: false })
        .limit(100);
      setArchiveActivity((logs || []) as Array<{ id: string; action: string; created_at: string; metadata: Record<string, unknown> | null; entity_id: string | null }>);
    } else {
      setArchiveActivity([]);
    }
    setLoading(false);
  };

  const handleArchiveTender = async (tender: SavedTenderRow) => {
    const { error } = await supabase.from("tenders").update({ deleted_at: new Date().toISOString() }).eq("id", tender.id);
    if (error) {
      alert(`Archive failed: ${error.message}`);
      return;
    }
    await logActivity("tender_archived", "tender", tender.id, { title: tender.title });
    await fetchTenders();
  };

  const handleRestoreTender = async (tender: SavedTenderRow) => {
    if (!window.confirm("Restore this archived tender row?")) return;
    const { error } = await supabase.from("tenders").update({ deleted_at: null }).eq("id", tender.id);
    if (error) {
      alert(`Restore failed: ${error.message}`);
      return;
    }
    await logActivity("tender_restored", "tender", tender.id, { title: tender.title });
    await fetchTenders();
  };

  const handleDeleteTenderPermanently = async (tender: SavedTenderRow) => {
    if (!window.confirm("Delete this tender permanently? This cannot be undone.")) return;
    setDeletingTenderIds((prev) => {
      const next = new Set(prev);
      next.add(tender.id);
      return next;
    });
    window.setTimeout(() => {
      setDeletingTenderIds((prev) => {
        const next = new Set(prev);
        next.delete(tender.id);
        return next;
      });
    }, 3000);

    const { error } = await supabase.from("tenders").delete().eq("id", tender.id);
    if (error) {
      alert(`Delete failed: ${error.message}`);
      return;
    }
    await logActivity("tender_deleted", "tender", tender.id, { title: tender.title });
    await fetchTenders();
  };

  const filtered = useMemo(() => {
    return tenders.filter((t) => {
      const matchSearch =
        t.title?.toLowerCase().includes(search.toLowerCase()) ||
        t.reference_no?.toLowerCase().includes(search.toLowerCase()) ||
        t.authority_name?.toLowerCase().includes(search.toLowerCase());
      const matchStatus =
        statusFilter === "all" || t.status?.toLowerCase() === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [tenders, search, statusFilter]);

  const uniqueStatuses = Array.from(
    new Set(tenders.map((t) => t.status).filter(Boolean))
  ) as string[];

  const stats = useMemo(() => {
    const now = Date.now();
    const weekMs = 7 * 86400000;
    let active = 0;
    let closingSoon = 0;
    let overdue = 0;
    for (const t of tenders) {
      const s = t.status?.toLowerCase();
      if (s === "active" || s === "open") active++;
      if (t.bid_end_date) {
        const end = new Date(t.bid_end_date).getTime();
        if (end < now) overdue++;
        else if (end - now <= weekMs) closingSoon++;
      }
    }
    return { total: tenders.length, active, closingSoon, overdue };
  }, [tenders]);

  const hasFilters = search || statusFilter !== "all";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between animate-fade-in">
        <div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold text-gradient-navy">
            Your tenders
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Saved in your library — open a row for full detail, documents, and AI
            checks
          </p>
        </div>
        <div className="flex flex-col items-stretch sm:items-end gap-3">
          {isSuperAdmin && (
            <div className="inline-flex rounded-xl border border-border/60 bg-card p-1">
              <button
                type="button"
                onClick={() => setViewMode("active")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${viewMode === "active" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Active
              </button>
              <button
                type="button"
                onClick={() => setViewMode("archive")}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${viewMode === "archive" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
              >
                Archive
              </button>
            </div>
          )}
          <Link
            to="/import"
            className="inline-flex items-center justify-center gap-2.5 rounded-xl bg-gradient-gold px-5 py-3 text-sm font-bold text-accent-foreground shadow-glow-gold transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Sparkles className="h-4 w-4" aria-hidden />
            Upload to TARA AI
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          title="Total"
          value={loading ? "—" : stats.total}
          icon={FileText}
          variant="gold"
        />
        <StatCard
          title="Active / open"
          value={loading ? "—" : stats.active}
          icon={CheckCircle}
          variant="success"
        />
        <StatCard
          title="Closing ≤7 days"
          value={loading ? "—" : stats.closingSoon}
          icon={Clock}
          variant="info"
        />
        <StatCard
          title="Past deadline"
          value={loading ? "—" : stats.overdue}
          icon={AlertTriangle}
          variant="gold"
        />
      </div>

      <div className="glass-card rounded-2xl border border-border/50 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by title, reference, or authority…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full rounded-xl border border-input bg-background/60 py-3 pl-11 pr-4 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent/30 transition-all"
            />
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <SlidersHorizontal className="h-4 w-4 text-muted-foreground shrink-0" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-input bg-background/60 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50 transition-all min-w-[140px]"
            >
              <option value="all">All statuses</option>
              {uniqueStatuses.map((s) => (
                <option key={s} value={s.toLowerCase()}>
                  {s}
                </option>
              ))}
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("all");
                }}
                className="rounded-xl border border-input bg-background/60 p-3 text-muted-foreground transition-all hover:text-destructive hover:border-destructive/30"
                aria-label="Clear filters"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <p className="text-xs font-mono text-muted-foreground">
        Showing{" "}
        <span className="font-bold text-foreground">{filtered.length}</span> of{" "}
        {tenders.length} tenders
      </p>

      {loading ? (
        <div className="glass-card rounded-2xl border border-border/50 p-12 flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-full border-2 border-accent/30 border-t-accent animate-spin" />
          <p className="text-sm text-muted-foreground">Loading your tenders…</p>
        </div>
      ) : (
        <SavedTendersTable
          tenders={filtered}
          showArchiveActions={isSuperAdmin}
          onArchive={viewMode === "active" ? handleArchiveTender : undefined}
          onRestore={viewMode === "archive" ? handleRestoreTender : undefined}
          onDeletePermanent={isSuperAdmin ? handleDeleteTenderPermanently : undefined}
          deletingTenderIds={deletingTenderIds}
        />
      )}

      {isSuperAdmin && viewMode === "archive" && (
        <div className="glass-card rounded-2xl border border-border/50 p-4">
          <h3 className="text-sm font-bold text-foreground">Archive activity log</h3>
          <div className="mt-3 space-y-2">
            {archiveActivity.length === 0 ? (
              <p className="text-xs text-muted-foreground">No archive activity yet.</p>
            ) : (
              archiveActivity.map((entry) => (
                <div key={entry.id} className="rounded-lg border border-border/40 bg-muted/20 px-3 py-2 text-xs">
                  <span className="font-semibold text-foreground">{entry.action.replace("_", " ")}</span>{" "}
                  <span className="text-muted-foreground">
                    · {new Date(entry.created_at).toLocaleString("en-IN")}
                  </span>
                  <div className="text-muted-foreground mt-0.5">
                    {String((entry.metadata?.title as string | undefined) || "Untitled tender")}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TenderList;

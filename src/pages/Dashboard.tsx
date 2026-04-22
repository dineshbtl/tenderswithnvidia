import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { FileText, CheckCircle, AlertTriangle, Clock, Upload, Search, SlidersHorizontal, X } from 'lucide-react';
import { supabase } from '@/supabaseClient';
import { useAuth } from '@/contexts/AuthContext';
import { StatCard } from '@/components/tender/StatCard';
import { AlertsBanner } from '@/components/tender/AlertsBanner';
import { SavedTendersTable, type SavedTenderRow } from '@/components/tender/SavedTendersTable';

export default function Dashboard() {
  const { user } = useAuth();
  const location = useLocation();
  const [tenders, setTenders] = useState<SavedTenderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const fetchTenders = useCallback(async () => {
    setLoading(true);
    setFetchError(null);
    let data: SavedTenderRow[] | null = null;
    let error: { message: string } | null = null;
    try {
      const res = await supabase
        .from('tenders')
        .select('id, title, reference_no, authority_name, bid_end_date, status, created_at, deleted_at')
        .is('deleted_at', null)
        .order('created_at', { ascending: false });
      data = res.data as SavedTenderRow[] | null;
      error = res.error ? { message: res.error.message } : null;
    } catch (e: any) {
      error = { message: e?.message || 'Failed to load tenders' };
    }

    // Fallback for DBs where tender soft-delete migration isn't applied yet.
    if (error?.message?.toLowerCase().includes('deleted_at')) {
      const fallback = await supabase
        .from('tenders')
        .select('id, title, reference_no, authority_name, bid_end_date, status, created_at')
        .order('created_at', { ascending: false });
      data = (fallback.data || []) as SavedTenderRow[];
      error = fallback.error ? { message: fallback.error.message } : null;
    }

    if (error) {
      console.error(error);
      setFetchError(error.message);
      setTenders([]);
    } else {
      setTenders(data ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!user?.id) return;
    void fetchTenders();
  }, [user?.id, fetchTenders, location.pathname]);

  useEffect(() => {
    if (!user?.id) return;
    const onVis = () => {
      if (document.visibilityState === 'visible') void fetchTenders();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [user?.id, fetchTenders]);

  const filtered = useMemo(() => {
    return tenders.filter((t) => {
      if (statusFilter !== 'all' && (t.status ?? '').toLowerCase() !== statusFilter) return false;
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return (
        (t.title ?? '').toLowerCase().includes(q) ||
        (t.reference_no ?? '').toLowerCase().includes(q) ||
        (t.authority_name ?? '').toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q)
      );
    });
  }, [tenders, search, statusFilter]);

  const stats = useMemo(() => {
    const now = Date.now();
    const weekMs = 7 * 86400000;
    let active = 0;
    let closingSoon = 0;
    let overdue = 0;
    for (const t of tenders) {
      const s = (t.status ?? '').toLowerCase();
      if (s === 'active' || s === 'open') active++;
      if (t.bid_end_date) {
        const end = new Date(t.bid_end_date).getTime();
        if (end < now) overdue++;
        else if (end - now <= weekMs) closingSoon++;
      }
    }
    return { total: tenders.length, active, closingSoon, overdue };
  }, [tenders]);

  const uniqueStatuses = Array.from(new Set(tenders.map((t) => t.status).filter(Boolean))) as string[];
  const hasFilters = search || statusFilter !== 'all';

  const alertRows = useMemo(
    () =>
      tenders.map((t) => ({
        id: t.id,
        title: t.title,
        bid_end_date: t.bid_end_date,
        created_at: t.created_at ?? null,
        status: t.status,
      })),
    [tenders],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between animate-fade-in">
        <div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold text-gradient-navy">BTL - TARA</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Tender Analysis & Recommendation Assistant
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/tenders"
            className="inline-flex items-center gap-2.5 rounded-xl border border-border bg-card px-5 py-3 text-sm font-bold text-foreground shadow-sm transition-all hover:bg-muted/50"
          >
            <FileText className="h-4 w-4" />
            Your tenders
          </Link>
          <Link
            to="/import"
            className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-gold px-5 py-3 text-sm font-bold text-accent-foreground shadow-glow-gold transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Upload className="h-4 w-4" />
            Upload to TARA AI
          </Link>
        </div>
      </div>

      {fetchError && (
        <div className="rounded-xl border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          <p className="font-semibold">Could not load tenders</p>
          <p className="mt-1 opacity-90">{fetchError}</p>
          <button
            type="button"
            onClick={() => void fetchTenders()}
            className="mt-2 text-xs font-bold underline underline-offset-2"
          >
            Retry
          </button>
        </div>
      )}

      <AlertsBanner tenders={alertRows} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Total saved" value={loading ? '—' : stats.total} icon={FileText} variant="gold" />
        <StatCard title="Active / open" value={loading ? '—' : stats.active} icon={CheckCircle} variant="success" />
        <StatCard title="Closing ≤7 days" value={loading ? '—' : stats.closingSoon} icon={Clock} variant="info" />
        <StatCard title="Past deadline" value={loading ? '—' : stats.overdue} icon={AlertTriangle} variant="gold" />
      </div>

      <div className="glass-card rounded-2xl border border-border/50 p-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by title, reference, authority, or ID…"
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
                <option key={s} value={(s ?? '').toLowerCase()}>
                  {s}
                </option>
              ))}
            </select>
            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('all');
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
        Showing <span className="font-bold text-foreground">{filtered.length}</span> of {tenders.length} tenders
      </p>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading your library…</p>
      ) : (
        <SavedTendersTable tenders={filtered} />
      )}
    </div>
  );
}

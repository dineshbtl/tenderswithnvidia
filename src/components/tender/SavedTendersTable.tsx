import { useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp, MoreHorizontal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { DbTenderStatusBadge } from '@/components/tender/DbTenderStatusBadge';
import { cn } from '@/lib/utils';

export interface SavedTenderRow {
  id: string;
  title: string;
  reference_no: string | null;
  authority_name: string | null;
  bid_end_date: string | null;
  status: string | null;
  created_at?: string | null;
  deleted_at?: string | null;
}

type SortKey = 'title' | 'authority_name' | 'created_at' | 'bid_end_date' | 'status';

const PAGE_SIZE = 10;

export function SavedTendersTable({
  tenders,
  showArchiveActions = false,
  onArchive,
  onRestore,
  onDeletePermanent,
  deletingTenderIds,
}: {
  tenders: SavedTenderRow[];
  showArchiveActions?: boolean;
  onArchive?: (tender: SavedTenderRow) => void;
  onRestore?: (tender: SavedTenderRow) => void;
  onDeletePermanent?: (tender: SavedTenderRow) => void;
  deletingTenderIds?: Set<string>;
}) {
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState<SortKey>('created_at');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(0);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'bid_end_date' || key === 'created_at' ? 'desc' : 'asc');
    }
    setPage(0);
  };

  const sorted = useMemo(() => {
    return [...tenders].sort((a, b) => {
      let aVal: string | number = '';
      let bVal: string | number = '';
      if (sortKey === 'bid_end_date') {
        const ad = a.bid_end_date ? new Date(a.bid_end_date).getTime() : 0;
        const bd = b.bid_end_date ? new Date(b.bid_end_date).getTime() : 0;
        aVal = ad;
        bVal = bd;
      } else if (sortKey === 'created_at') {
        const ad = a.created_at ? new Date(a.created_at).getTime() : 0;
        const bd = b.created_at ? new Date(b.created_at).getTime() : 0;
        aVal = ad;
        bVal = bd;
      } else {
        aVal = (a[sortKey] ?? '').toString().toLowerCase();
        bVal = (b[sortKey] ?? '').toString().toLowerCase();
      }
      const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [tenders, sortKey, sortDir]);

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const paginated = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ChevronDown className="h-3 w-3 opacity-30" />;
    return sortDir === 'asc' ? (
      <ChevronUp className="h-3 w-3 text-accent" />
    ) : (
      <ChevronDown className="h-3 w-3 text-accent" />
    );
  };

  const getPageNumbers = () => {
    const pages: (number | 'ellipsis')[] = [];
    if (totalPages <= 7) {
      for (let i = 0; i < totalPages; i++) pages.push(i);
    } else {
      pages.push(0);
      if (page > 2) pages.push('ellipsis');
      for (let i = Math.max(1, page - 1); i <= Math.min(totalPages - 2, page + 1); i++) pages.push(i);
      if (page < totalPages - 3) pages.push('ellipsis');
      pages.push(totalPages - 1);
    }
    return pages;
  };

  const formatClosing = (dateStr: string | null) => {
    if (!dateStr) return { label: '—', urgent: false, overdue: false };
    const date = new Date(dateStr);
    const now = new Date();
    const overdue = date < now;
    const daysLeft = Math.ceil((date.getTime() - now.getTime()) / 86400000);
    const urgent = !overdue && daysLeft >= 0 && daysLeft <= 7;
    return {
      label: date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
      urgent,
      overdue,
    };
  };

  const formatCreated = (dateStr: string | null | undefined) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  };

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-border/50 glass-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/50 bg-muted/30">
                <th className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => handleSort('title')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    Tender <SortIcon col="title" />
                  </button>
                </th>
                <th className="hidden px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground md:table-cell">
                  Reference
                </th>
                <th className="hidden px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground lg:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort('authority_name')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    Authority <SortIcon col="authority_name" />
                  </button>
                </th>
                <th className="hidden px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground sm:table-cell">
                  <button
                    type="button"
                    onClick={() => handleSort('created_at')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    Created <SortIcon col="created_at" />
                  </button>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => handleSort('bid_end_date')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    Bid end <SortIcon col="bid_end_date" />
                  </button>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <button
                    type="button"
                    onClick={() => handleSort('status')}
                    className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors"
                  >
                    Status <SortIcon col="status" />
                  </button>
                </th>
                <th className="px-5 py-4 text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((tender, idx) => {
                const closing = formatClosing(tender.bid_end_date);
                return (
                  <tr
                    key={tender.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => navigate(`/tenders/${tender.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        navigate(`/tenders/${tender.id}`);
                      }
                    }}
                    className="border-b border-border/30 transition-all hover:bg-accent/5 group animate-fade-in cursor-pointer"
                    style={{ animationDelay: `${idx * 30}ms` }}
                  >
                    <td className="px-5 py-4">
                      <div className="max-w-xs sm:max-w-md min-w-0">
                        <p className="font-semibold text-card-foreground line-clamp-2 leading-snug group-hover:text-accent transition-colors">
                          {tender.title}
                        </p>
                        <p className="text-xs text-muted-foreground truncate mt-0.5 md:hidden font-mono">
                          {tender.reference_no || '—'}
                        </p>
                        <p className="text-[11px] text-muted-foreground/90 mt-0.5 sm:hidden">
                          Created {formatCreated(tender.created_at ?? null)}
                        </p>
                      </div>
                    </td>
                    <td className="hidden px-5 py-4 md:table-cell">
                      <span className="font-mono text-xs text-muted-foreground rounded-lg bg-muted/50 px-2 py-1">
                        {tender.reference_no || '—'}
                      </span>
                    </td>
                    <td className="hidden px-5 py-4 text-muted-foreground text-xs lg:table-cell max-w-[200px] truncate">
                      {tender.authority_name || '—'}
                    </td>
                    <td className="hidden px-5 py-4 text-muted-foreground text-xs sm:table-cell whitespace-nowrap">
                      {formatCreated(tender.created_at ?? null)}
                    </td>
                    <td className="px-5 py-4 whitespace-nowrap align-middle">
                      <span
                        className={cn(
                          'inline-flex font-mono text-xs px-2 py-1 rounded-lg tabular-nums whitespace-nowrap',
                          closing.overdue
                            ? 'font-semibold text-destructive bg-destructive/10'
                            : closing.urgent
                              ? 'font-bold text-destructive bg-destructive/10'
                              : 'text-muted-foreground'
                        )}
                      >
                        {closing.label}
                      </span>
                    </td>
                    <td className="px-5 py-4" onClick={(e) => e.stopPropagation()}>
                      <DbTenderStatusBadge status={tender.status} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="relative inline-flex items-center" onClick={(e) => e.stopPropagation()}>
                        <details className="group">
                          <summary className="list-none inline-flex cursor-pointer items-center justify-center rounded-lg p-2 text-muted-foreground transition-all hover:text-accent hover:bg-accent/10">
                            <MoreHorizontal className="h-4 w-4" />
                          </summary>
                          <div className="absolute right-0 z-20 mt-1 min-w-[170px] rounded-lg border border-border/70 bg-card p-1 shadow-lg">
                            <button
                              type="button"
                              onClick={() => navigate(`/tenders/${tender.id}`)}
                              className="block w-full rounded-md px-3 py-2 text-left text-xs font-medium text-foreground hover:bg-muted/60"
                            >
                              View details
                            </button>
                            {showArchiveActions && onArchive && !tender.deleted_at && (
                              <button
                                type="button"
                                onClick={() => onArchive(tender)}
                                className="block w-full rounded-md px-3 py-2 text-left text-xs font-medium text-amber-700 hover:bg-amber-50"
                              >
                                Archive
                              </button>
                            )}
                            {showArchiveActions && onRestore && tender.deleted_at && (
                              <button
                                type="button"
                                onClick={() => onRestore(tender)}
                                className="block w-full rounded-md px-3 py-2 text-left text-xs font-medium text-emerald-700 hover:bg-emerald-50"
                              >
                                Restore
                              </button>
                            )}
                            {showArchiveActions && onDeletePermanent && (
                              <button
                                type="button"
                                onClick={() => onDeletePermanent(tender)}
                                disabled={Boolean(deletingTenderIds?.has(tender.id))}
                                className="block w-full rounded-md px-3 py-2 text-left text-xs font-medium text-destructive hover:bg-destructive/10 disabled:opacity-50 disabled:cursor-not-allowed"
                              >
                                {deletingTenderIds?.has(tender.id) ? "Deleting..." : "Delete permanently"}
                              </button>
                            )}
                          </div>
                        </details>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {sorted.length === 0 && (
          <div className="py-16 text-center text-muted-foreground">
            <p className="text-lg font-display font-semibold">No tenders found</p>
            <p className="text-sm mt-1">Try adjusting your search or filters</p>
          </div>
        )}
      </div>

      {sorted.length > 0 && totalPages > 1 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-mono text-muted-foreground">
            Page <span className="font-bold text-foreground">{page + 1}</span> of {totalPages} · {sorted.length}{' '}
            results
          </p>
          <div className="flex items-center gap-1 flex-wrap">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={page === 0}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground transition-all hover:text-foreground hover:border-accent/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            {getPageNumbers().map((p, i) =>
              p === 'ellipsis' ? (
                <span key={`e${i}`} className="px-2 text-muted-foreground">
                  ···
                </span>
              ) : (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPage(p)}
                  className={cn(
                    'h-9 w-9 rounded-xl text-xs font-bold transition-all',
                    page === p
                      ? 'bg-gradient-gold text-accent-foreground shadow-glow-gold'
                      : 'border border-border bg-card text-muted-foreground hover:text-foreground hover:border-accent/30'
                  )}
                >
                  {p + 1}
                </button>
              )
            )}
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={page === totalPages - 1}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground transition-all hover:text-foreground hover:border-accent/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Next <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

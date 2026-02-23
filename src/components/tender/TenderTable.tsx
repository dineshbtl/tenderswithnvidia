import { useState } from 'react';
import { ExternalLink, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Eye } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { SourceBadge } from './SourceBadge';
import type { Tender, TenderStatus } from '@/data/mockTenders';
import { cn } from '@/lib/utils';

interface TenderTableProps {
  tenders: Tender[];
  onStatusChange: (id: string, status: TenderStatus) => void;
}

type SortKey = 'publishDate' | 'closingDate' | 'title' | 'organization';
const PAGE_SIZE = 10;

export function TenderTable({ tenders, onStatusChange }: TenderTableProps) {
  const navigate = useNavigate();
  const [sortKey, setSortKey] = useState<SortKey>('closingDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(0);
  };

  const sorted = [...tenders].sort((a, b) => {
    const aVal = a[sortKey];
    const bVal = b[sortKey];
    const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const totalPages = Math.ceil(sorted.length / PAGE_SIZE);
  const paginated = sorted.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ChevronDown className="h-3 w-3 opacity-30" />;
    return sortDir === 'asc'
      ? <ChevronUp className="h-3 w-3 text-accent" />
      : <ChevronDown className="h-3 w-3 text-accent" />;
  };

  const statusOptions: TenderStatus[] = ['new', 'interested', 'applied', 'junk'];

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

  return (
    <div className="space-y-4">
      <div className="overflow-hidden rounded-2xl border border-border/50 glass-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/50 bg-muted/30">
                <th className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <button onClick={() => handleSort('title')} className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors">
                    Tender <SortIcon col="title" />
                  </button>
                </th>
                <th className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">Source</th>
                <th className="hidden px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground md:table-cell">Location</th>
                <th className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  <button onClick={() => handleSort('closingDate')} className="inline-flex items-center gap-1.5 hover:text-foreground transition-colors">
                    Closing <SortIcon col="closingDate" />
                  </button>
                </th>
                <th className="hidden px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground lg:table-cell">Value</th>
                <th className="px-5 py-4 text-left text-xs font-bold uppercase tracking-wider text-muted-foreground">Status</th>
                <th className="px-5 py-4 text-right text-xs font-bold uppercase tracking-wider text-muted-foreground">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((tender, idx) => {
                const isUrgent = new Date(tender.closingDate) < new Date(Date.now() + 7 * 86400000);
                return (
                  <tr
                    key={tender.id}
                    className="border-b border-border/30 transition-all hover:bg-accent/5 group animate-fade-in"
                    style={{ animationDelay: `${idx * 30}ms` }}
                  >
                    <td className="px-5 py-4">
                      <div className="max-w-xs">
                        <p className="font-semibold text-card-foreground truncate group-hover:text-accent transition-colors">{tender.title}</p>
                        <p className="text-xs text-muted-foreground truncate mt-0.5">{tender.organization}</p>
                      </div>
                    </td>
                    <td className="px-5 py-4">
                      <SourceBadge sourceId={tender.sourceId} />
                    </td>
                    <td className="hidden px-5 py-4 text-muted-foreground text-xs md:table-cell">
                      {tender.location}
                    </td>
                    <td className="px-5 py-4">
                      <span className={cn(
                        'font-mono text-xs px-2 py-1 rounded-lg',
                        isUrgent ? 'font-bold text-destructive bg-destructive/10' : 'text-muted-foreground'
                      )}>
                        {tender.closingDate}
                      </span>
                    </td>
                    <td className="hidden px-5 py-4 font-mono text-xs text-card-foreground lg:table-cell">
                      {tender.value}
                    </td>
                    <td className="px-5 py-4" onClick={e => e.stopPropagation()}>
                      <select
                        value={tender.status}
                        onChange={e => onStatusChange(tender.id, e.target.value as TenderStatus)}
                        className="rounded-lg border border-border bg-background/60 px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-accent/50 transition-all"
                      >
                        {statusOptions.map(s => (
                          <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-5 py-4 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          onClick={() => navigate(`/tender/${tender.id}`)}
                          className="inline-flex rounded-lg p-2 text-muted-foreground transition-all hover:text-accent hover:bg-accent/10"
                          title="View Details"
                        >
                          <Eye className="h-4 w-4" />
                        </button>
                        <a
                          href={tender.tenderUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex rounded-lg p-2 text-muted-foreground transition-all hover:text-info hover:bg-info/10"
                          onClick={e => e.stopPropagation()}
                        >
                          <ExternalLink className="h-4 w-4" />
                        </a>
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
            <p className="text-sm mt-1">Try adjusting your filters</p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-xs font-mono text-muted-foreground">
            Page <span className="font-bold text-foreground">{page + 1}</span> of {totalPages} · {sorted.length} results
          </p>
          <div className="flex items-center gap-1">
            <button
              onClick={() => setPage(p => Math.max(0, p - 1))}
              disabled={page === 0}
              className="inline-flex items-center gap-1 rounded-xl border border-border bg-card px-3 py-2 text-xs font-semibold text-muted-foreground transition-all hover:text-foreground hover:border-accent/30 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> Prev
            </button>
            {getPageNumbers().map((p, i) =>
              p === 'ellipsis' ? (
                <span key={`e${i}`} className="px-2 text-muted-foreground">···</span>
              ) : (
                <button
                  key={p}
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
              onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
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

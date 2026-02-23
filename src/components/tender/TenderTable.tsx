import { useState } from 'react';
import { ExternalLink, ChevronDown, ChevronUp } from 'lucide-react';
import { StatusBadge } from './StatusBadge';
import { SourceBadge } from './SourceBadge';
import type { Tender, TenderStatus } from '@/data/mockTenders';
import { cn } from '@/lib/utils';

interface TenderTableProps {
  tenders: Tender[];
  onStatusChange: (id: string, status: TenderStatus) => void;
}

type SortKey = 'publishDate' | 'closingDate' | 'title' | 'organization';

export function TenderTable({ tenders, onStatusChange }: TenderTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('closingDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc');
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const sorted = [...tenders].sort((a, b) => {
    const aVal = a[sortKey];
    const bVal = b[sortKey];
    const cmp = aVal < bVal ? -1 : aVal > bVal ? 1 : 0;
    return sortDir === 'asc' ? cmp : -cmp;
  });

  const SortIcon = ({ col }: { col: SortKey }) => {
    if (sortKey !== col) return <ChevronDown className="h-3 w-3 opacity-30" />;
    return sortDir === 'asc'
      ? <ChevronUp className="h-3 w-3 text-accent" />
      : <ChevronDown className="h-3 w-3 text-accent" />;
  };

  const statusOptions: TenderStatus[] = ['new', 'interested', 'applied', 'junk'];

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card shadow-card">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              <th className="px-4 py-3 text-left font-semibold text-muted-foreground">
                <button onClick={() => handleSort('title')} className="inline-flex items-center gap-1 hover:text-foreground">
                  Tender <SortIcon col="title" />
                </button>
              </th>
              <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Source</th>
              <th className="hidden px-4 py-3 text-left font-semibold text-muted-foreground md:table-cell">Location</th>
              <th className="px-4 py-3 text-left font-semibold text-muted-foreground">
                <button onClick={() => handleSort('closingDate')} className="inline-flex items-center gap-1 hover:text-foreground">
                  Closing <SortIcon col="closingDate" />
                </button>
              </th>
              <th className="hidden px-4 py-3 text-left font-semibold text-muted-foreground lg:table-cell">Value</th>
              <th className="px-4 py-3 text-left font-semibold text-muted-foreground">Status</th>
              <th className="px-4 py-3 text-right font-semibold text-muted-foreground">Link</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map(tender => {
              const isExpanded = expandedId === tender.id;
              const isUrgent = new Date(tender.closingDate) < new Date(Date.now() + 7 * 86400000);
              return (
                <tr
                  key={tender.id}
                  className={cn(
                    'border-b border-border transition-colors hover:bg-muted/30 cursor-pointer',
                    isExpanded && 'bg-muted/20'
                  )}
                  onClick={() => setExpandedId(isExpanded ? null : tender.id)}
                >
                  <td className="px-4 py-3">
                    <div className="max-w-xs">
                      <p className="font-medium text-card-foreground truncate">{tender.title}</p>
                      <p className="text-xs text-muted-foreground truncate">{tender.organization}</p>
                      {isExpanded && (
                        <div className="mt-2 space-y-1">
                          <p className="text-xs text-muted-foreground whitespace-normal">{tender.description}</p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {tender.keywords.map(k => (
                              <span key={k} className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-mono text-primary">
                                {k}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <SourceBadge sourceId={tender.sourceId} />
                  </td>
                  <td className="hidden px-4 py-3 text-muted-foreground md:table-cell">
                    {tender.location}
                  </td>
                  <td className="px-4 py-3">
                    <span className={cn(
                      'font-mono text-xs',
                      isUrgent ? 'font-bold text-destructive' : 'text-muted-foreground'
                    )}>
                      {tender.closingDate}
                    </span>
                  </td>
                  <td className="hidden px-4 py-3 font-mono text-xs text-card-foreground lg:table-cell">
                    {tender.value}
                  </td>
                  <td className="px-4 py-3" onClick={e => e.stopPropagation()}>
                    <select
                      value={tender.status}
                      onChange={e => onStatusChange(tender.id, e.target.value as TenderStatus)}
                      className="rounded border border-border bg-card px-2 py-1 text-xs font-medium focus:outline-none focus:ring-1 focus:ring-ring"
                    >
                      {statusOptions.map(s => (
                        <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3 text-right" onClick={e => e.stopPropagation()}>
                    <a
                      href={tender.tenderUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex rounded p-1 text-muted-foreground transition-colors hover:text-accent"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </a>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {sorted.length === 0 && (
        <div className="py-12 text-center text-muted-foreground">
          No tenders match your filters.
        </div>
      )}
    </div>
  );
}

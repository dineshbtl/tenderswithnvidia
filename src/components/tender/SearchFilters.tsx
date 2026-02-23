import { Search, SlidersHorizontal, X } from 'lucide-react';
import type { TenderStatus } from '@/data/mockTenders';
import { TENDER_SOURCES } from '@/data/mockTenders';

interface SearchFiltersProps {
  search: string;
  onSearchChange: (v: string) => void;
  statusFilter: TenderStatus | 'all';
  onStatusChange: (v: TenderStatus | 'all') => void;
  sourceFilter: string;
  onSourceChange: (v: string) => void;
}

export function SearchFilters({
  search, onSearchChange,
  statusFilter, onStatusChange,
  sourceFilter, onSourceChange,
}: SearchFiltersProps) {
  const hasFilters = search || statusFilter !== 'all' || sourceFilter !== 'all';

  return (
    <div className="glass-card rounded-2xl border border-border/50 p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search tenders by title, org, keyword..."
            value={search}
            onChange={e => onSearchChange(e.target.value)}
            className="w-full rounded-xl border border-input bg-background/60 py-3 pl-11 pr-4 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent/30 transition-all"
          />
        </div>
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
          <select
            value={statusFilter}
            onChange={e => onStatusChange(e.target.value as TenderStatus | 'all')}
            className="rounded-xl border border-input bg-background/60 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50 transition-all"
          >
            <option value="all">All Status</option>
            <option value="new">New</option>
            <option value="interested">Interested</option>
            <option value="applied">Applied</option>
            <option value="junk">Junk</option>
          </select>
          <select
            value={sourceFilter}
            onChange={e => onSourceChange(e.target.value)}
            className="rounded-xl border border-input bg-background/60 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-accent/50 transition-all"
          >
            <option value="all">All Sources</option>
            {TENDER_SOURCES.map(s => (
              <option key={s.id} value={s.id}>{s.shortName}</option>
            ))}
          </select>
          {hasFilters && (
            <button
              onClick={() => { onSearchChange(''); onStatusChange('all'); onSourceChange('all'); }}
              className="rounded-xl border border-input bg-background/60 p-3 text-muted-foreground transition-all hover:text-destructive hover:border-destructive/30"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

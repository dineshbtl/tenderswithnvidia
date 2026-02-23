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
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <div className="relative flex-1">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          placeholder="Search tenders by title, org, keyword..."
          value={search}
          onChange={e => onSearchChange(e.target.value)}
          className="w-full rounded-lg border border-input bg-card py-2.5 pl-10 pr-4 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
      </div>
      <div className="flex items-center gap-2">
        <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
        <select
          value={statusFilter}
          onChange={e => onStatusChange(e.target.value as TenderStatus | 'all')}
          className="rounded-lg border border-input bg-card px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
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
          className="rounded-lg border border-input bg-card px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
        >
          <option value="all">All Sources</option>
          {TENDER_SOURCES.map(s => (
            <option key={s.id} value={s.id}>{s.shortName}</option>
          ))}
        </select>
        {hasFilters && (
          <button
            onClick={() => { onSearchChange(''); onStatusChange('all'); onSourceChange('all'); }}
            className="rounded-lg border border-input bg-card p-2.5 text-muted-foreground transition-colors hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>
    </div>
  );
}

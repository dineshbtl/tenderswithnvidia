import { cn } from '@/lib/utils';
import type { TenderTier } from '@/data/mockTenders';
import { TENDER_SOURCES } from '@/data/mockTenders';

export function SourceBadge({ sourceId }: { sourceId: string }) {
  const source = TENDER_SOURCES.find(s => s.id === sourceId);
  if (!source) return null;

  return (
    <span className={cn(
      'inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-mono font-medium',
      source.tier === 'diamond'
        ? 'bg-accent/15 text-accent-foreground'
        : 'bg-secondary text-secondary-foreground'
    )}>
      {source.tier === 'diamond' && <span className="text-accent">◆</span>}
      {source.shortName}
    </span>
  );
}

import { cn } from '@/lib/utils';
import { TENDER_SOURCES } from '@/data/mockTenders';

export function SourceBadge({ sourceId }: { sourceId: string }) {
  const source = TENDER_SOURCES.find(s => s.id === sourceId);
  if (!source) return null;

  return (
    <span className={cn(
      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-mono font-semibold',
      source.tier === 'diamond'
        ? 'bg-accent/10 text-accent-foreground border border-accent/20'
        : 'bg-secondary/80 text-secondary-foreground border border-border/50'
    )}>
      {source.tier === 'diamond' && <span className="text-accent text-[10px]">◆</span>}
      {source.shortName}
    </span>
  );
}

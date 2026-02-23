import { cn } from '@/lib/utils';
import type { TenderStatus } from '@/data/mockTenders';

const statusConfig: Record<TenderStatus, { label: string; className: string }> = {
  new: { label: 'New', className: 'bg-info/10 text-info border-info/20' },
  interested: { label: 'Interested', className: 'bg-accent/15 text-accent-foreground border-accent/30' },
  applied: { label: 'Applied', className: 'bg-success/10 text-success border-success/20' },
  junk: { label: 'Junk', className: 'bg-muted text-muted-foreground border-border' },
};

export function StatusBadge({ status }: { status: TenderStatus }) {
  const config = statusConfig[status];
  return (
    <span className={cn(
      'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold',
      config.className
    )}>
      {config.label}
    </span>
  );
}

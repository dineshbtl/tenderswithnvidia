import { cn } from '@/lib/utils';

/** Status chip for Supabase `tenders.status` (not mock dashboard statuses). */
export function DbTenderStatusBadge({ status }: { status?: string | null }) {
  const raw = status?.trim() || 'Unknown';
  const s = raw.toLowerCase().replace(/\s+/g, '_');

  const className = (() => {
    if (s === 'active' || s === 'open')
      return 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border-emerald-500/30';
    if (s === 'new')
      return 'bg-sky-500/12 text-sky-800 dark:text-sky-300 border-sky-500/30';
    if (s === 'draft')
      return 'bg-slate-500/12 text-slate-700 dark:text-slate-300 border-slate-400/35';
    if (s === 'submitted' || s === 'bid_submitted')
      return 'bg-violet-500/12 text-violet-800 dark:text-violet-300 border-violet-500/30';
    if (s === 'pending' || s === 'under_review' || s === 'review')
      return 'bg-amber-500/15 text-amber-900 dark:text-amber-300 border-amber-500/35';
    if (s === 'closed' || s === 'expired')
      return 'bg-destructive/12 text-destructive border-destructive/30';
    if (s === 'cancelled' || s === 'withdrawn')
      return 'bg-orange-500/12 text-orange-800 dark:text-orange-300 border-orange-500/35';
    if (s === 'won' || s === 'awarded' || s === 'shortlisted')
      return 'bg-teal-500/12 text-teal-900 dark:text-teal-300 border-teal-500/30';
    if (s === 'lost' || s === 'rejected' || s === 'not_awarded')
      return 'bg-rose-500/12 text-rose-800 dark:text-rose-300 border-rose-500/30';
    if (s === 'unknown')
      return 'bg-muted text-muted-foreground border-border/60';
    return 'bg-indigo-500/10 text-indigo-800 dark:text-indigo-300 border-indigo-500/25';
  })();

  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold capitalize whitespace-nowrap',
        className
      )}
    >
      {raw.replace(/_/g, ' ')}
    </span>
  );
}

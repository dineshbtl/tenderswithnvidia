import { ExternalLink } from 'lucide-react';
import { TENDER_SOURCES } from '@/data/mockTenders';

export default function Sources() {
  const gold = TENDER_SOURCES.filter(s => s.tier === 'gold');
  const diamond = TENDER_SOURCES.filter(s => s.tier === 'diamond');

  const SourceRow = ({ source }: { source: typeof TENDER_SOURCES[0] }) => (
    <div className="flex items-center justify-between rounded-lg border border-border bg-card px-4 py-3 shadow-card transition-shadow hover:shadow-card-hover">
      <div className="flex items-center gap-3">
        <div className="flex h-2 w-2 rounded-full bg-success" />
        <div>
          <p className="text-sm font-semibold text-card-foreground">{source.name}</p>
          <p className="font-mono text-xs text-muted-foreground">{source.shortName}</p>
        </div>
      </div>
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 rounded-md border border-input px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        Visit <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Tender Sources</h1>
        <p className="text-sm text-muted-foreground">All configured portals for tender aggregation</p>
      </div>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <span className="text-accent font-bold text-lg">◆</span>
          <h2 className="text-lg font-semibold text-foreground">Diamond Tier</h2>
          <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-mono font-semibold text-accent-foreground">
            Playwright
          </span>
        </div>
        <div className="space-y-2">
          {diamond.map(s => <SourceRow key={s.id} source={s} />)}
        </div>
      </section>

      <section>
        <div className="mb-3 flex items-center gap-2">
          <h2 className="text-lg font-semibold text-foreground">Gold Tier</h2>
          <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-mono font-semibold text-secondary-foreground">
            RSS
          </span>
        </div>
        <div className="space-y-2">
          {gold.map(s => <SourceRow key={s.id} source={s} />)}
        </div>
      </section>
    </div>
  );
}

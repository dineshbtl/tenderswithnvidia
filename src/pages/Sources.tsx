import { ExternalLink, Zap, Radio } from 'lucide-react';
import { TENDER_SOURCES } from '@/data/mockTenders';

export default function Sources() {
  const gold = TENDER_SOURCES.filter(s => s.tier === 'gold');
  const diamond = TENDER_SOURCES.filter(s => s.tier === 'diamond');

  const SourceRow = ({ source }: { source: typeof TENDER_SOURCES[0] }) => (
    <div className="flex items-center justify-between rounded-2xl border border-border/50 glass-card px-5 py-4 transition-all duration-200 hover:shadow-card-hover hover:-translate-y-0.5 group animate-fade-in">
      <div className="flex items-center gap-4">
        <div className="flex h-2.5 w-2.5 rounded-full bg-success animate-pulse" />
        <div>
          <p className="text-sm font-bold text-card-foreground group-hover:text-gradient-gold transition-colors">{source.name}</p>
          <p className="font-mono text-[11px] text-muted-foreground mt-0.5">{source.shortName}</p>
        </div>
      </div>
      <a
        href={source.url}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-2 rounded-xl border border-border bg-background/60 px-4 py-2 text-xs font-semibold text-muted-foreground transition-all hover:text-accent hover:border-accent/30"
      >
        Visit <ExternalLink className="h-3 w-3" />
      </a>
    </div>
  );

  return (
    <div className="space-y-8 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl lg:text-3xl font-bold text-gradient-navy">Tender Sources</h1>
        <p className="text-sm text-muted-foreground mt-1">All configured portals for tender aggregation</p>
      </div>

      <section>
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-xl bg-accent/10 p-2 border border-accent/20">
            <Zap className="h-4 w-4 text-accent" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-foreground">Diamond Tier</h2>
            <span className="rounded-lg bg-accent/10 px-2.5 py-0.5 text-[11px] font-mono font-bold text-accent-foreground border border-accent/20">
              Playwright
            </span>
          </div>
        </div>
        <div className="space-y-2">
          {diamond.map(s => <SourceRow key={s.id} source={s} />)}
        </div>
      </section>

      <section>
        <div className="mb-4 flex items-center gap-3">
          <div className="rounded-xl bg-secondary p-2 border border-border/50">
            <Radio className="h-4 w-4 text-muted-foreground" />
          </div>
          <div>
            <h2 className="font-display text-lg font-bold text-foreground">Gold Tier</h2>
            <span className="rounded-lg bg-secondary px-2.5 py-0.5 text-[11px] font-mono font-bold text-secondary-foreground border border-border/50">
              RSS
            </span>
          </div>
        </div>
        <div className="space-y-2">
          {gold.map(s => <SourceRow key={s.id} source={s} />)}
        </div>
      </section>
    </div>
  );
}

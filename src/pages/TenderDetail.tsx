import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, ExternalLink, Calendar, MapPin, Building2, Tag, IndianRupee, Clock } from 'lucide-react';
import { MOCK_TENDERS, TENDER_SOURCES } from '@/data/mockTenders';
import { StatusBadge } from '@/components/tender/StatusBadge';
import { SourceBadge } from '@/components/tender/SourceBadge';
import { cn } from '@/lib/utils';

export default function TenderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const tender = MOCK_TENDERS.find(t => t.id === id);

  if (!tender) {
    return (
      <div className="flex flex-col items-center justify-center py-24 animate-fade-in">
        <p className="text-lg font-display font-bold text-foreground">Tender Not Found</p>
        <p className="text-sm text-muted-foreground mt-1">The tender you're looking for doesn't exist.</p>
        <button
          onClick={() => navigate('/')}
          className="mt-6 inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </button>
      </div>
    );
  }

  const source = TENDER_SOURCES.find(s => s.id === tender.sourceId);
  const closingDate = new Date(tender.closingDate);
  const daysLeft = Math.ceil((closingDate.getTime() - Date.now()) / 86400000);
  const isUrgent = daysLeft >= 0 && daysLeft <= 7;

  const details = [
    { icon: Building2, label: 'Organization', value: tender.organization },
    { icon: MapPin, label: 'Location', value: tender.location },
    { icon: IndianRupee, label: 'Estimated Value', value: tender.value },
    { icon: Calendar, label: 'Published', value: tender.publishDate },
    { icon: Clock, label: 'Closing Date', value: tender.closingDate },
    { icon: Tag, label: 'Category', value: tender.category },
  ];

  return (
    <div className="max-w-4xl mx-auto space-y-6 animate-fade-in">
      {/* Back button */}
      <button
        onClick={() => navigate('/')}
        className="inline-flex items-center gap-2 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="h-4 w-4" /> Back to Dashboard
      </button>

      {/* Header card */}
      <div className="glass-card rounded-2xl border border-border/50 p-6 lg:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-3 flex-1 min-w-0">
            <div className="flex items-center gap-3 flex-wrap">
              <StatusBadge status={tender.status} />
              <SourceBadge sourceId={tender.sourceId} />
              {isUrgent && daysLeft >= 0 && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-destructive/10 border border-destructive/20 px-2.5 py-1 text-[11px] font-bold text-destructive">
                  <Clock className="h-3 w-3" /> {daysLeft === 0 ? 'Closes today!' : `${daysLeft} days left`}
                </span>
              )}
            </div>
            <h1 className="font-display text-xl lg:text-2xl font-bold text-foreground leading-tight">{tender.title}</h1>
            <p className="font-mono text-xs text-muted-foreground">ID: {tender.id}</p>
          </div>
          <a
            href={tender.tenderUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-gold px-5 py-3 text-sm font-bold text-accent-foreground shadow-glow-gold transition-all hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap"
          >
            Visit Portal <ExternalLink className="h-4 w-4" />
          </a>
        </div>
      </div>

      {/* Details grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {details.map(({ icon: Icon, label, value }) => (
          <div key={label} className="glass-card rounded-2xl border border-border/50 p-5">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-muted p-2.5">
                <Icon className="h-4 w-4 text-muted-foreground" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{label}</p>
                <p className={cn(
                  'text-sm font-semibold text-card-foreground mt-0.5',
                  label === 'Closing Date' && isUrgent && 'text-destructive'
                )}>
                  {value}
                </p>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Description */}
      <div className="glass-card rounded-2xl border border-border/50 p-6 lg:p-8">
        <h2 className="font-display text-lg font-bold text-foreground mb-3">Description</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{tender.description}</p>
      </div>

      {/* Keywords */}
      <div className="glass-card rounded-2xl border border-border/50 p-6 lg:p-8">
        <h2 className="font-display text-lg font-bold text-foreground mb-4">Keywords</h2>
        <div className="flex flex-wrap gap-2">
          {tender.keywords.map(k => (
            <span key={k} className="rounded-xl bg-primary/8 border border-primary/15 px-3 py-1.5 text-xs font-mono font-semibold text-primary">
              {k}
            </span>
          ))}
        </div>
      </div>

      {/* Source info */}
      {source && (
        <div className="glass-card rounded-2xl border border-border/50 p-6 lg:p-8">
          <h2 className="font-display text-lg font-bold text-foreground mb-3">Source Portal</h2>
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-semibold text-card-foreground">{source.name}</p>
              <p className="text-xs text-muted-foreground font-mono mt-1">{source.url}</p>
            </div>
            <span className={cn(
              'rounded-lg px-3 py-1.5 text-xs font-bold uppercase tracking-wider',
              source.tier === 'diamond'
                ? 'bg-accent/10 text-accent-foreground border border-accent/20'
                : 'bg-secondary text-secondary-foreground border border-border/50'
            )}>
              {source.tier} tier
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

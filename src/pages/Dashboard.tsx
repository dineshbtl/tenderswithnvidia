import { useState, useMemo } from 'react';
import { FileText, Star, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';
import { MOCK_TENDERS, type Tender, type TenderStatus } from '@/data/mockTenders';
import { StatCard } from '@/components/tender/StatCard';
import { SearchFilters } from '@/components/tender/SearchFilters';
import { TenderTable } from '@/components/tender/TenderTable';
import { AlertsBanner } from '@/components/tender/AlertsBanner';

export default function Dashboard() {
  const [tenders, setTenders] = useState<Tender[]>(MOCK_TENDERS);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TenderStatus | 'all'>('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [scraping, setScraping] = useState(false);

  const filtered = useMemo(() => {
    return tenders.filter(t => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (sourceFilter !== 'all' && t.sourceId !== sourceFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.organization.toLowerCase().includes(q) ||
          t.keywords.some(k => k.toLowerCase().includes(q)) ||
          t.location.toLowerCase().includes(q) ||
          t.id.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tenders, search, statusFilter, sourceFilter]);

  const stats = useMemo(() => ({
    total: tenders.length,
    new: tenders.filter(t => t.status === 'new').length,
    interested: tenders.filter(t => t.status === 'interested').length,
    applied: tenders.filter(t => t.status === 'applied').length,
  }), [tenders]);

  const handleStatusChange = (id: string, status: TenderStatus) => {
    setTenders(prev => prev.map(t => t.id === id ? { ...t, status } : t));
  };

  const handleScrape = () => {
    setScraping(true);
    setTimeout(() => setScraping(false), 2000);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between animate-fade-in">
        <div>
          <h1 className="font-display text-2xl lg:text-3xl font-bold text-gradient-navy">Tender Dashboard</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Aggregated from <span className="font-mono font-bold text-gradient-gold">30+</span> government & private portals
          </p>
        </div>
        <button
          onClick={handleScrape}
          disabled={scraping}
          className="inline-flex items-center gap-2.5 rounded-xl bg-gradient-gold px-5 py-3 text-sm font-bold text-accent-foreground shadow-glow-gold transition-all hover:scale-[1.02] active:scale-[0.98] disabled:opacity-60 disabled:hover:scale-100"
        >
          <RefreshCw className={`h-4 w-4 ${scraping ? 'animate-spin' : ''}`} />
          {scraping ? 'Scraping...' : 'Run Scrapers'}
        </button>
      </div>

      {/* Alerts */}
      <AlertsBanner tenders={tenders} />

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard title="Total Tenders" value={stats.total} icon={FileText} variant="gold" trend="+12 today" />
        <StatCard title="New" value={stats.new} icon={AlertTriangle} variant="info" />
        <StatCard title="Interested" value={stats.interested} icon={Star} variant="gold" />
        <StatCard title="Applied" value={stats.applied} icon={CheckCircle} variant="success" />
      </div>

      {/* Search & Filters */}
      <SearchFilters
        search={search}
        onSearchChange={setSearch}
        statusFilter={statusFilter}
        onStatusChange={setStatusFilter}
        sourceFilter={sourceFilter}
        onSourceChange={setSourceFilter}
      />

      {/* Results count */}
      <p className="text-xs font-mono text-muted-foreground">
        Showing <span className="font-bold text-foreground">{filtered.length}</span> of {tenders.length} tenders
      </p>

      {/* Table */}
      <TenderTable tenders={filtered} onStatusChange={handleStatusChange} />
    </div>
  );
}

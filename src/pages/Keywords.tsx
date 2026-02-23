import { useState } from 'react';
import { Plus, X, Tag, Sparkles } from 'lucide-react';
import { DEFAULT_KEYWORDS } from '@/data/mockTenders';

export default function Keywords() {
  const [keywords, setKeywords] = useState(DEFAULT_KEYWORDS);
  const [input, setInput] = useState('');

  const addKeyword = () => {
    const trimmed = input.trim();
    if (trimmed && !keywords.includes(trimmed)) {
      setKeywords(prev => [...prev, trimmed]);
      setInput('');
    }
  };

  const removeKeyword = (kw: string) => {
    setKeywords(prev => prev.filter(k => k !== kw));
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="font-display text-2xl lg:text-3xl font-bold text-gradient-navy">Keyword Filters</h1>
        <p className="text-sm text-muted-foreground mt-1">Tenders are filtered to match these keywords (CCTV, Surveillance, Security focus)</p>
      </div>

      <div className="glass-card rounded-2xl border border-border/50 p-4">
        <div className="flex gap-3">
          <input
            type="text"
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && addKeyword()}
            placeholder="Add a keyword..."
            className="flex-1 rounded-xl border border-input bg-background/60 px-4 py-3 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-accent/50 focus:border-accent/30 transition-all"
          />
          <button
            onClick={addKeyword}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-gold px-5 py-3 text-sm font-bold text-accent-foreground shadow-glow-gold transition-all hover:scale-[1.02] active:scale-[0.98]"
          >
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
      </div>

      <div className="glass-card rounded-2xl border border-border/50 p-6 lg:p-8">
        <div className="mb-5 flex items-center gap-3">
          <div className="rounded-xl bg-accent/10 p-2.5 border border-accent/20">
            <Sparkles className="h-4 w-4 text-accent" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-card-foreground">Active Keywords</h2>
            <p className="text-xs text-muted-foreground font-mono">{keywords.length} keywords configured</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2.5">
          {keywords.map(kw => (
            <span
              key={kw}
              className="inline-flex items-center gap-2 rounded-xl border border-accent/20 bg-accent/8 px-4 py-2 text-sm font-semibold text-accent-foreground transition-all hover:shadow-sm group"
            >
              {kw}
              <button
                onClick={() => removeKeyword(kw)}
                className="rounded-lg p-0.5 opacity-40 group-hover:opacity-100 transition-opacity hover:bg-accent/20"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

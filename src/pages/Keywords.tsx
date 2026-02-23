import { useState } from 'react';
import { Plus, X, Tag } from 'lucide-react';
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
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Keyword Filters</h1>
        <p className="text-sm text-muted-foreground">Tenders are filtered to match these keywords (CCTV, Surveillance, Security focus)</p>
      </div>

      <div className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && addKeyword()}
          placeholder="Add a keyword..."
          className="flex-1 rounded-lg border border-input bg-card px-4 py-2.5 text-sm placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
        />
        <button
          onClick={addKeyword}
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Plus className="h-4 w-4" /> Add
        </button>
      </div>

      <div className="rounded-lg border border-border bg-card p-6 shadow-card">
        <div className="mb-4 flex items-center gap-2">
          <Tag className="h-4 w-4 text-accent" />
          <h2 className="text-sm font-semibold text-card-foreground">Active Keywords ({keywords.length})</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          {keywords.map(kw => (
            <span
              key={kw}
              className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent/10 px-3 py-1.5 text-sm font-medium text-accent-foreground"
            >
              {kw}
              <button
                onClick={() => removeKeyword(kw)}
                className="rounded-full p-0.5 transition-colors hover:bg-accent/20"
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

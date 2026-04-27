import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import type { SummarySection } from '@/lib/groqSummarize';
import { Calendar, CircleDot, FileCheck2, Hash } from 'lucide-react';

const KEY_SECTION_HINTS = ['synopsis', 'key date', 'eligibility', 'scope', 'financial', 'technical', 'emd', 'fee', 'deadline', 'strategic', 'oem', 'manufacturer', 'specification', 'bidder'];

type DateMeta = {
  event: string;
  date: string;
  diffDays: number | null;
};

function parsePossibleDate(value: string): Date | null {
  const raw = value?.trim();
  if (!raw) return null;
  const direct = new Date(raw);
  if (!Number.isNaN(direct.getTime())) return direct;
  const dmYMatch = raw.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})$/);
  if (!dmYMatch) return null;
  const day = Number(dmYMatch[1]);
  const month = Number(dmYMatch[2]) - 1;
  const yearRaw = Number(dmYMatch[3]);
  const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
  const parsed = new Date(year, month, day);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function extractKeyPoints(sections: SummarySection[], max = 10): string[] {
  const out: string[] = [];
  const seen = new Set<string>();

  const pushLine = (s: string) => {
    // Strip bullet chars, then strip markdown stars/hashes
    const t = s.replace(/^[-•*\d.)\s]+/, '')
             .replace(/[*#_~]+/g, '') // Remove all common markdown symbols
             .trim();
    if (t.length < 12 || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };

  for (const sec of sections) {
    const title = sec.title?.toLowerCase() ?? '';
    const pri = KEY_SECTION_HINTS.some((h) => title.includes(h));
    const lines = sec.content.split('\n').map((l) => l.trim()).filter(Boolean);

    for (const line of lines) {
      if (out.length >= max) break;
      if (line.includes(':') && line.length < 220) pushLine(line);
      else if (pri && (/^[-•*\d]/.test(line) || line.length < 160)) pushLine(line);
    }
  }

  for (const sec of sections) {
    if (out.length >= max) break;
    for (const line of sec.content.split('\n')) {
      const t = line.trim();
      if (out.length >= max) break;
      if (t.length > 15 && t.length < 200) pushLine(t);
    }
  }

  return out.slice(0, max);
}

function SectionBody({ content, compact, sectionTitle }: { content: string; compact?: boolean; sectionTitle?: string }) {
  const normalizedTitle = (sectionTitle || '').toLowerCase();
  const isSynopsis = normalizedTitle.includes('synopsis');
  const isDateSection = /key\s*date|date|schedule|timeline/i.test(normalizedTitle);

  const isEligibilitySection = /eligibility|bidder|oem|manufacturer/i.test(normalizedTitle);
  const isStructuredKV = isSynopsis || isEligibilitySection || /financials|fees/i.test(normalizedTitle);

  if (isStructuredKV) {
    const lines = content.split('\n').map((l) => l.trim()).filter(Boolean);
    const rows: { key: string; value: string; isBullet: boolean }[] = [];

    for (const line of lines) {
      if (/^[-•*]\s/.test(line)) {
        rows.push({ key: '', value: line.replace(/^[-•*]\s*/, ''), isBullet: true });
      } else {
        const parts = line.split(':');
        // Only treat as KV if key is short (likely a label) and value exists
        if (parts.length >= 2 && parts[0].length < 40) {
          rows.push({ key: parts[0].trim(), value: parts.slice(1).join(':').trim(), isBullet: false });
        } else {
          rows.push({ key: '', value: line, isBullet: false });
        }
      }
    }

    return (
      <div className="space-y-3">
        {rows.map((row, idx) => {
          if (row.isBullet) {
            return (
              <div key={idx} className="flex items-start gap-3 px-1">
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-accent/60" />
                <span className="text-[14px] leading-relaxed text-foreground/90">{row.value}</span>
              </div>
            );
          }
          if (row.key) {
            return (
              <div key={idx} className="group relative rounded-xl border border-border/40 bg-muted/5 p-3 transition-colors hover:bg-muted/10">
                <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground/80">{row.key}</div>
                <div className="text-[14px] font-medium leading-relaxed text-foreground">{row.value}</div>
              </div>
            );
          }
          return (
            <div key={idx} className="text-[14px] leading-relaxed text-foreground/90 whitespace-pre-wrap px-1">
              {row.value}
            </div>
          );
        })}
      </div>
    );
  }

  if (isDateSection) {
    const todayNow = new Date();
    const today = new Date(todayNow.getFullYear(), todayNow.getMonth(), todayNow.getDate());
    const rows = content
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        const parts = line.includes('—') ? line.split('—') : line.split(':');
        if (parts.length < 2) return null;
        const event = parts[0].trim();
        const date = parts.slice(1).join(' ').trim();
        const parsed = parsePossibleDate(date);
        if (!parsed) return { event, date, diffDays: null } as DateMeta;
        const normalized = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
        const diffDays = Math.ceil((normalized.getTime() - today.getTime()) / 86400000);
        return { event, date, diffDays } as DateMeta;
      })
      .filter((row): row is DateMeta => Boolean(row))
      .sort((a, b) => {
        if (a.diffDays === null && b.diffDays === null) return 0;
        if (a.diffDays === null) return 1;
        if (b.diffDays === null) return -1;
        const aPast = a.diffDays < 0;
        const bPast = b.diffDays < 0;
        if (aPast !== bPast) return aPast ? 1 : -1;
        return aPast ? b.diffDays - a.diffDays : a.diffDays - b.diffDays;
      });

    const nextDeadline = rows.find((r) => r.diffDays !== null && r.diffDays >= 0) || null;

    return (
      <div className="space-y-2.5">
        {nextDeadline && (
          <div className="flex flex-wrap items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-3 py-2.5">
            <span className="text-[10px] font-bold uppercase tracking-wide text-blue-700">Next deadline</span>
            <span className="text-sm font-semibold text-slate-900">{nextDeadline.event}</span>
            <span className="text-sm font-medium text-blue-900">{nextDeadline.date}</span>
            <span className="ml-auto rounded-full border border-blue-300 bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-900">
              {nextDeadline.diffDays === 0 ? 'Today' : `${nextDeadline.diffDays} day${nextDeadline.diffDays > 1 ? 's' : ''} left`}
            </span>
          </div>
        )}

        {rows.map((row, idx) => (
          <div key={`${row.event}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 bg-card px-3 py-2.5">
            <span className="text-sm font-medium text-foreground">{row.event}</span>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-blue-700">{row.date}</span>
              {row.diffDays !== null && (
                <span
                  className={cn(
                    'rounded-full border px-2 py-0.5 text-[10px] font-bold',
                    row.diffDays === 0 && 'border-teal-300 bg-teal-100 text-teal-800',
                    row.diffDays !== null && row.diffDays > 0 && 'border-blue-300 bg-blue-100 text-blue-900',
                    row.diffDays !== null && row.diffDays < 0 && 'border-red-300 bg-red-100 text-red-800',
                  )}
                >
                  {row.diffDays === 0
                    ? 'Today'
                    : row.diffDays > 0
                      ? `${row.diffDays} day${row.diffDays > 1 ? 's' : ''} left`
                      : `${Math.abs(row.diffDays)} day${Math.abs(row.diffDays) > 1 ? 's' : ''} overdue`}
                </span>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  const processMarkdown = (txt: string) => {
    // 1. Handle bolding: **text** -> <strong>text</strong>
    // Works across lines thanks to [\s\S]
    let html = txt.replace(/\*\*([\s\S]*?)\*\*/g, '<strong class="font-bold text-foreground">$1</strong>');
    
    // 2. Handle simple line breaks: \n -> <br/>
    html = html.replace(/\n/g, '<br/>');
    
    return { __html: html };
  };

  // Split into blocks by double newlines (paragraphs)
  const paragraphBlocks = content.split(/\n\n+/);
  const blocks: ReactNode[] = [];
  let uid = 0;

  for (const block of paragraphBlocks) {
    const rawLines = block.split('\n').map(l => l.trim()).filter(Boolean);
    if (rawLines.length === 0) continue;

    const isList = rawLines.every(l => /^[-•*]\s/.test(l) || /^\d+[.)]\s/.test(l));

    if (isList) {
      blocks.push(
        <ul key={`ul-${uid++}`} className={cn('space-y-2', compact ? 'text-[13px]' : 'text-sm')}>
          {rawLines.map((line, i) => {
            const t = line.replace(/^[-•*]\s*/, '').replace(/^\d+[.)]\s*/, '');
            return (
              <li key={i} className="flex gap-3 text-foreground/90 leading-relaxed border-l-2 border-accent/25 pl-4">
                <span className="min-w-0 flex-1" dangerouslySetInnerHTML={processMarkdown(t)} />
              </li>
            );
          })}
        </ul>
      );
    } else {
      blocks.push(
        <div 
          key={`p-${uid++}`} 
          className={cn(
            'leading-relaxed text-foreground/90', 
            compact ? 'text-[13px]' : 'text-sm'
          )}
          dangerouslySetInnerHTML={processMarkdown(block.trim())}
        />
      );
    }
  }

  return <div className="space-y-6">{blocks}</div>;
}

interface TenderAuditReportViewProps {
  sections: SummarySection[];
  referenceLabel?: string;
  titleLabel?: string;
  raw?: string | null;
}

/** Formal audit-style layout: key points strip + numbered sections (PwD / NIT-style readability). */
export function TenderAuditReportView({
  sections,
  referenceLabel,
  titleLabel,
  raw,
}: TenderAuditReportViewProps) {
  const keyPoints = extractKeyPoints(sections);

  return (
    <div className="space-y-5">
      <div className="overflow-hidden rounded-2xl border border-border/60 bg-card shadow-sm">
        <div className="border-b border-border/50 bg-primary/[0.04] px-5 py-4 sm:px-6">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-[10px] font-bold uppercase tracking-[0.25em] text-muted-foreground">
                Tender audit report
              </p>
              {titleLabel && (
                <h2 className="font-display mt-1 text-lg font-bold leading-snug text-foreground sm:text-xl">
                  {titleLabel}
                </h2>
              )}
              {referenceLabel && (
                <p className="mt-1.5 flex items-center gap-2 font-mono text-xs text-muted-foreground">
                  <Hash className="h-3.5 w-3.5 opacity-60" />
                  {referenceLabel}
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <FileCheck2 className="h-4 w-4 text-accent" />
              Structured extraction
            </div>
          </div>
        </div>

        {keyPoints.length > 0 && (
          <div className="border-b border-border/50 bg-accent/[0.06] px-5 py-4 sm:px-6">
            <div className="mb-3 flex items-center gap-2">
              <CircleDot className="h-4 w-4 text-accent" />
              <h3 className="font-display text-sm font-bold uppercase tracking-wide text-foreground">
                Key points at a glance
              </h3>
            </div>
            <ol className="grid gap-2 text-sm leading-snug text-card-foreground sm:grid-cols-2">
              {keyPoints.map((k, i) => (
                <li
                  key={i}
                  className="flex items-start gap-2.5 rounded-lg border border-border/55 bg-card/75 px-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                >
                  <span className="mt-0.5 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent/15 px-1.5 text-[11px] font-bold text-accent">
                    {i + 1}
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] leading-snug text-foreground/90">
                    {k}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>

      <div className="space-y-8 px-2 py-4">
        {sections.map((sec, idx) => {
          const isDates =
            /key\s*date|date|schedule|timeline/i.test(sec.title) ||
            sec.content.includes('—') ||
            /\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/.test(sec.content);

          return (
            <div key={`${sec.title}-${idx}`} className="animate-in fade-in slide-in-from-bottom-2 duration-500">
              <div className="mb-4 flex items-center gap-3 border-b border-border/40 pb-2">
                {isDates ? (
                  <Calendar className="h-5 w-5 text-blue-600" />
                ) : (
                  <div className="h-2 w-2 rounded-full bg-primary/60" />
                )}
                <h3 className="font-display text-lg font-bold tracking-tight text-foreground sm:text-xl">
                  {sec.title}
                </h3>
              </div>
              <div className="pl-0 sm:pl-5">
                <SectionBody content={sec.content} compact={sec.content.length > 2000} sectionTitle={sec.title} />
              </div>
            </div>
          );
        })}
      </div>

      {raw?.trim() && (
        <details className="group rounded-xl border border-dashed border-border/60 bg-muted/15">
          <summary className="cursor-pointer px-4 py-3 text-xs font-semibold text-muted-foreground">
            Raw model output (appendix)
          </summary>
          <pre className="max-h-64 overflow-auto border-t border-border/40 px-4 py-3 font-mono text-[11px] leading-relaxed text-muted-foreground">
            {raw}
          </pre>
        </details>
      )}
    </div>
  );
}

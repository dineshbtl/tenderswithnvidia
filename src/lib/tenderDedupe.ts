import { supabase } from "../supabaseClient";
import type { ExtractedTenderFields } from "./groqSummarize";

export type DuplicateMatchReason = "reference" | "reference_normalized" | "title_date" | "file";

export interface DuplicateMatch {
  id: string;
  title: string;
  reason: DuplicateMatchReason;
}

function normalizeRef(ref: string): string {
  return ref.replace(/\s+/g, " ").trim();
}

/** Same reference matching as full duplicate check — used before any LLM extract/summarize. */
export async function matchTenderByReferenceNo(refRaw: string): Promise<DuplicateMatch | null> {
  const ref = normalizeRef(refRaw);
  if (!ref) return null;

  const { data: byExact, error: e1 } = await supabase
    .from("tenders")
    .select("id, title")
    .eq("reference_no", ref)
    .order("created_at", { ascending: false })
    .limit(1);
  if (!e1 && byExact?.length) return { id: byExact[0].id, title: String(byExact[0].title ?? "Tender"), reason: "reference" };

  const { data: byIlike } = await supabase
    .from("tenders")
    .select("id, title, reference_no")
    .ilike("reference_no", ref)
    .limit(5);
  const refLow = ref.toLowerCase();
  if (byIlike?.length) {
    for (const row of byIlike) {
      const r = row.reference_no as string | null;
      if (!r) continue;
      if (normalizeRef(r).toLowerCase() === refLow)
        return { id: row.id, title: String(row.title ?? "Tender"), reason: "reference_normalized" };
    }
  }

  return null;
}

/**
 * Pull likely tender reference strings from raw OCR/text (no LLM).
 * Used to query Supabase before calling Groq for extract/summarize.
 */
export function extractReferenceCandidatesFromText(rawText: string): string[] {
  const t = rawText.replace(/\r\n/g, "\n");
  const seen = new Set<string>();
  const add = (s: string | undefined) => {
    const v = normalizeRef(s ?? "");
    if (v.length >= 6 && v.length <= 200) seen.add(v);
  };

  const patterns: RegExp[] = [
    /IFB\s*NO\.?\s*[:\s]*([A-Z0-9/.\\-]+(?:\/[A-Z0-9/.\\-]+)*)/gi,
    /(?:Tender|Reference|Ref\.?)\s*No\.?\s*[:\s]*([A-Z0-9/.\\-]+(?:\/[A-Z0-9/.\\-]+)*)/gi,
    /NIT\s*(?:No\.?)?\s*[:\s]*([A-Z0-9/.\\-]+(?:\/[A-Z0-9/.\\-]+)*)/gi,
    /(?:Bid\s+)?ID\s*[:\s]+([A-Z0-9/.\\-]+(?:\/[A-Z0-9/.\\-]+)*)/gi,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    const r = new RegExp(re.source, re.flags);
    while ((m = r.exec(t)) !== null) {
      add(m[1]);
    }
  }

  // Slash-heavy IDs often seen in Indian e-procurement (e.g. 734/SCOPE/RC/…/2024)
  const slashy = t.match(/\b\d{2,5}\/[A-Z]{2,10}(?:\/[A-Z0-9]{2,20})+\/\d{4}\b/gi);
  if (slashy) for (const x of slashy) add(x);

  return [...seen].slice(0, 12);
}

/** If the same main file was already stored, match without reading reference from the document. */
export async function matchTenderByMainFileFingerprint(main: File): Promise<DuplicateMatch | null> {
  const { data: docs, error: dErr } = await supabase
    .from("tender_documents")
    .select("tender_id")
    .eq("file_name", main.name)
    .eq("file_size", main.size)
    .limit(1);
  if (dErr || !docs?.length) return null;
  const tid = docs[0].tender_id as string;
  const { data: row } = await supabase.from("tenders").select("id, title").eq("id", tid).maybeSingle();
  if (!row) return null;
  return { id: row.id as string, title: String(row.title ?? "Tender"), reason: "file" };
}

/**
 * Supabase-only: detect an existing library tender **before** Groq extract/summarize.
 * Order: same file name+size → reference candidates from raw text (regex).
 * Ollama is not involved; eligibility still uses Ollama later when configured.
 */
export async function findLibraryDuplicateBeforeLlm(mainFiles: File[], rawText: string): Promise<DuplicateMatch | null> {
  const main = mainFiles[0];
  if (main) {
    const byFile = await matchTenderByMainFileFingerprint(main);
    if (byFile) return byFile;
  }

  const candidates = extractReferenceCandidatesFromText(rawText);
  for (const ref of candidates) {
    const m = await matchTenderByReferenceNo(ref);
    if (m) return m;
  }

  return null;
}

/** Cross-check library before inserting another row for the same tender. */
export async function findExistingLibraryDuplicate(
  fields: ExtractedTenderFields,
  mainFiles: File[],
): Promise<DuplicateMatch | null> {
  const refRaw = fields.reference_no?.trim();
  if (refRaw) {
    const m = await matchTenderByReferenceNo(refRaw);
    if (m) return m;
  }

  const title = fields.title?.trim();
  const bid = fields.bid_end_date?.trim();
  if (title && title.length >= 6 && bid) {
    const { data: byTitleDate, error: e2 } = await supabase
      .from("tenders")
      .select("id, title")
      .eq("title", title)
      .eq("bid_end_date", bid)
      .order("created_at", { ascending: false })
      .limit(1);
    if (!e2 && byTitleDate?.length) return { id: byTitleDate[0].id, title: String(byTitleDate[0].title ?? "Tender"), reason: "title_date" };
  }

  const main = mainFiles[0];
  if (main) {
    const m = await matchTenderByMainFileFingerprint(main);
    if (m) return m;
  }

  return null;
}

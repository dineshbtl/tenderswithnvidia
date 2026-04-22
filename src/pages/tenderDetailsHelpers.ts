import type { EligibilityResult } from "../lib/groqSummarize";

export const getFileExt = (filename: string) => filename?.split(".").pop()?.toLowerCase() || "";

export type DateRowMeta = {
  event: string;
  date: string;
  parsedDate: Date | null;
  diffDays: number | null;
};

export const verdictFromChecks = (checks: { pass: boolean }[]): EligibilityResult["verdict"] => {
  if (!checks.length) return "unknown";
  const passed = checks.filter((c) => c.pass).length;
  if (passed === checks.length) return "eligible";
  if (passed === 0) return "not-eligible";
  return "partial";
};

function parseNumericMoney(v: unknown): number | null {
  if (v == null || v === "") return null;
  if (typeof v === "number" && Number.isFinite(v)) return v;
  const s = String(v).replace(/[,₹\s]/g, "").replace(/^[^\d.-]+/, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

export const fmtRupees = (v: unknown): string => {
  const n = parseNumericMoney(v);
  if (n != null) return `₹${n.toLocaleString("en-IN")}`;
  if (typeof v === "string" && v.trim()) return v.trim();
  return "—";
};

export const fmtYears = (v: unknown): string => {
  if (v == null || v === "") return "—";
  const n = typeof v === "number" ? v : Number(String(v).replace(/,/g, ""));
  if (Number.isFinite(n)) return `${n} year${n !== 1 ? "s" : ""}`;
  return String(v);
};

export const fmtDate = (d: string) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "long", year: "numeric" }) : "—";

export const isOverdue = (d: string) => d && new Date(d) < new Date();

const parsePossibleDate = (value: string): Date | null => {
  const raw = value?.trim();
  if (!raw) return null;
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) return parsed;

  const dmYMatch = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})$/);
  if (!dmYMatch) return null;
  const day = Number(dmYMatch[1]);
  const month = Number(dmYMatch[2]) - 1;
  const yearRaw = Number(dmYMatch[3]);
  const year = yearRaw < 100 ? 2000 + yearRaw : yearRaw;
  const fallback = new Date(year, month, day);
  if (Number.isNaN(fallback.getTime())) return null;
  return fallback;
};

export const buildDateMeta = (event: string, date: string, today: Date): DateRowMeta => {
  const parsedDate = parsePossibleDate(date);
  if (!parsedDate) return { event, date, parsedDate: null, diffDays: null };
  const normalized = new Date(parsedDate.getFullYear(), parsedDate.getMonth(), parsedDate.getDate());
  const diffDays = Math.ceil((normalized.getTime() - today.getTime()) / 86400000);
  return { event, date, parsedDate, diffDays };
};

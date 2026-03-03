import * as pdfjsLib from "pdfjs-dist";
import PdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";

// Use the locally bundled worker (served by Vite) — no CDN required
pdfjsLib.GlobalWorkerOptions.workerSrc = PdfWorkerUrl;

/**
 * Extracts all text from a PDF at the given URL.
 * Returns the full extracted text (all pages concatenated).
 */
export async function extractPdfText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch PDF: ${response.statusText}`);
  const arrayBuffer = await response.arrayBuffer();

  const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  const pages: string[] = [];

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ("str" in item ? item.str : ""))
      .join(" ");
    pages.push(pageText);
  }

  return pages.join("\n\n");
}

/**
 * Extracts all text from a DOCX file at the given URL using mammoth.
 */
export async function extractDocxText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch document: ${response.statusText}`);
  const arrayBuffer = await response.arrayBuffer();
  const result = await mammoth.extractRawText({ arrayBuffer });
  return result.value;
}

/**
 * Extracts text from an old binary .doc file.
 * Strategy:
 *  1. Try mammoth first — it works on some .doc files that are actually OOXML.
 *  2. Fall back to raw byte scanning: collect printable ASCII runs ≥ 5 chars.
 *     This is imperfect but yields enough text for AI summarization.
 */
async function extractDocBinaryText(arrayBuffer: ArrayBuffer): Promise<string> {
  // Attempt 1: mammoth (works when .doc is actually OOXML mislabelled)
  try {
    const result = await mammoth.extractRawText({ arrayBuffer });
    if (result.value && result.value.trim().length > 100) {
      return result.value;
    }
  } catch {
    // mammoth failed — fall through to binary scan
  }

  // Attempt 2: raw binary text extraction
  const bytes = new Uint8Array(arrayBuffer);
  const chunks: string[] = [];
  let cur: number[] = [];

  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b >= 32 && b <= 126) {
      cur.push(b);
    } else {
      if (cur.length >= 6) chunks.push(String.fromCharCode(...cur));
      cur = [];
    }
    // Also capture simple UTF-16 LE (common in .doc) — even bytes are often text
    if (i + 1 < bytes.length && bytes[i + 1] === 0 && b >= 32 && b <= 126) {
      // skip — will be picked up by the ASCII scan above
    }
  }
  if (cur.length >= 6) chunks.push(String.fromCharCode(...cur));

  // Keep only chunks that look like words (have at least 3 consecutive letters)
  const text = chunks
    .filter((s) => /[a-zA-Z]{3,}/.test(s))
    .join("\n");

  if (!text.trim()) {
    throw new Error(
      "Could not extract readable text from this .doc file. It may be password-protected or contain only images. Try re-saving it as .docx from Microsoft Word."
    );
  }
  return text;
}

/**
 * Dispatcher — picks the right extractor based on file extension.
 * Supports PDF (.pdf), modern Word (.docx), and legacy Word (.doc).
 */
export async function extractDocumentText(url: string, fileName: string): Promise<string> {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return extractPdfText(url);
  if (ext === "docx") return extractDocxText(url);
  if (ext === "doc") {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch document: ${response.statusText}`);
    const arrayBuffer = await response.arrayBuffer();
    return extractDocBinaryText(arrayBuffer);
  }
  throw new Error(`UNSUPPORTED_TYPE:${ext.toUpperCase()}`);
}

export interface SummarySection {
  title: string;
  content: string;
}

export interface TenderSummary {
  sections: SummarySection[];
  raw: string;
}

/**
 * Sends extracted text to Groq API and returns a structured tender summary.
 */
export async function summarizeDocument(
  text: string,
  fileName: string
): Promise<TenderSummary> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey || apiKey === "your-groq-api-key-here") {
    throw new Error("GROQ_KEY_MISSING");
  }

  // Truncate very long documents to avoid token limits (~12k chars ≈ ~3k tokens)
  const truncated = text.length > 12000 ? text.slice(0, 12000) + "\n\n[Document truncated for summary]" : text;

  const prompt = `You are an expert procurement analyst. Analyze the following tender document and produce a concise, structured summary.

Document: "${fileName}"

TEXT:
${truncated}

Respond ONLY with a JSON object in this exact format (no markdown, no extra text):
{
  "sections": [
    { "title": "Scope of Work", "content": "..." },
    { "title": "Key Dates", "content": "..." },
    { "title": "Financial Details", "content": "..." },
    { "title": "Eligibility & Requirements", "content": "..." },
    { "title": "Contact & Submission", "content": "..." },
    { "title": "Additional Notes", "content": "..." }
  ]
}

Rules:
- Each section should be 1–4 concise sentences.
- If a section has no relevant information, set content to "Not specified."
- Do not include any text outside the JSON.`;

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "openai/gpt-oss-20b",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.3,
      max_tokens: 2048,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API error: ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";

  // 1. Strip ALL markdown code fences (anywhere in the string)
  let cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .trim();

  // 2. Extract the outermost {...} JSON object block
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) cleaned = match[0];

  // 3. Try full JSON parse first
  try {
    const parsed = JSON.parse(cleaned) as TenderSummary;
    if (parsed.sections?.length) {
      return { ...parsed, raw };
    }
  } catch { /* fall through */ }

  // 4. Fallback: extract individual section objects via regex
  //    (handles truncated responses where the outer JSON is broken)
  const sectionMatches = [...cleaned.matchAll(/\{\s*"title"\s*:\s*"([^"]+)"\s*,\s*"content"\s*:\s*"((?:[^"\\]|\\.)*)"/g)];
  if (sectionMatches.length > 0) {
    return {
      raw,
      sections: sectionMatches.map((m) => ({
        title: m[1],
        content: m[2].replace(/\\n/g, "\n").replace(/\\"/g, '"'),
      })),
    };
  }

  // 5. Last resort: show cleaned text in a single card
  return {
    raw,
    sections: [{ title: "Summary", content: cleaned || raw }],
  };
}
/* ── AI Eligibility Check ──────────────────────────────────────── */

export interface EligibilityCheck {
  criterion: string;       // e.g. "Annual Turnover"
  required: string;        // e.g. "≥ ₹50 Lakhs"
  yours: string;           // e.g. "₹75 Lakhs"
  pass: boolean;
  note?: string;           // optional short explanation
}

export interface EligibilityResult {
  verdict: "eligible" | "partial" | "not-eligible" | "unknown";
  summary: string;         // 1–2 sentence overall assessment
  checks: EligibilityCheck[];
}

/**
 * Uses Groq to compare a company profile against all summarized tender
 * documents and returns a structured eligibility assessment.
 *
 * @param tenderSummaries  Array of {fileName, sections} from already-summarized docs
 * @param company          Company profile object from the company_profile table
 * @param tenderTitle      Optional tender title for context
 */
export async function checkTenderEligibility(
  tenderSummaries: { fileName: string; sections: SummarySection[] }[],
  company: Record<string, unknown>,
  tenderTitle?: string,
  companyDocSummaries?: { fileName: string; sections: SummarySection[] }[]
): Promise<EligibilityResult> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey || apiKey === "your-groq-api-key-here") throw new Error("GROQ_KEY_MISSING");

  if (!tenderSummaries.length) {
    throw new Error("NO_SUMMARIES");
  }

  // Build a readable tender summary block
  const tenderBlock = tenderSummaries
    .map((s) => `--- Document: ${s.fileName} ---\n` + s.sections.map((sec) => `[${sec.title}]\n${sec.content}`).join("\n\n"))
    .join("\n\n");

  // Build a readable company profile block
  const companyBlock = `
Company Name: ${company.company_name || "N/A"}
Registration Type: ${company.registration_type || "N/A"}
GST No: ${company.gst_no || "N/A"}
MSME Registered: ${company.msme_registered ? `Yes (${company.msme_category || "category not set"})` : "No"}
Avg. Annual Turnover (last 3 yrs): ${company.avg_annual_turnover ? `₹${Number(company.avg_annual_turnover).toLocaleString("en-IN")}` : "Not provided"}
Net Worth: ${company.net_worth ? `₹${Number(company.net_worth).toLocaleString("en-IN")}` : "Not provided"}
Largest Single Work Value: ${company.largest_work_value ? `₹${Number(company.largest_work_value).toLocaleString("en-IN")}` : "Not provided"}
Years of Experience: ${company.experience_years || "Not provided"}
Similar Works Completed: ${company.similar_works_count || "Not provided"}
Work Categories: ${(company.work_categories as string[] | undefined)?.join(", ") || "Not provided"}
States Worked In: ${(company.work_states as string[] | undefined)?.join(", ") || "Not provided"}
Contractor Class: ${company.contractor_class || "Not provided"}
Certifications: ${(company.certifications as string[] | undefined)?.join(", ") || "None"}
Licenses: ${(company.licenses as string[] | undefined)?.join(", ") || "None"}
Key Technical Personnel: ${company.key_personnel_count || "Not provided"}
Equipment Available: ${company.equipment_available ? "Yes" : "No"}
`.trim();

  const companyDocsBlock = companyDocSummaries?.length
    ? "\n\nCOMPANY SUPPORTING DOCUMENTS (already uploaded & summarized by company):\n" +
      companyDocSummaries
        .map((s) => `--- ${s.fileName} ---\n` + s.sections.map((sec) => `[${sec.title}]\n${sec.content}`).join("\n\n"))
        .join("\n\n")
    : "";

  const prompt = `You are a senior government procurement specialist in India. Analyze whether the following company is eligible to bid for this tender.

TENDER${tenderTitle ? ` (${tenderTitle})` : ""} DOCUMENTS SUMMARY:
${tenderBlock}

COMPANY PROFILE:
${companyBlock}${companyDocsBlock}

Based ONLY on what is mentioned in the tender documents, check every eligibility criterion you can find (turnover, experience, work value, MSME, certifications, licenses, contractor class, etc.).
If company supporting documents are provided, use them to verify company claims (e.g. if a turnover statement confirms ₹X turnover, use that figure).

Respond ONLY with a JSON object in exactly this format (no markdown, no extra text):
{
  "verdict": "eligible" | "partial" | "not-eligible" | "unknown",
  "summary": "1-2 sentence overall assessment",
  "checks": [
    {
      "criterion": "Criterion name",
      "required": "What the tender requires",
      "yours": "What the company has (or 'Not provided' if missing from profile)",
      "pass": true | false,
      "note": "Optional short note on why pass/fail"
    }
  ]
}

Rules:
- Only include criteria actually mentioned in the tender documents.
- If a criterion is mentioned in the tender but the company profile doesn't have the value, set pass to false and yours to "Not provided in profile".
- If the company meets MSME criteria that relax turnover/EMD requirements, note it.
- Be concise. Do not hallucinate requirements not in the tender.
- verdict is "eligible" if all checks pass, "partial" if some pass, "not-eligible" if none pass, "unknown" if no eligibility criteria found.`;

  const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model: "openai/gpt-oss-20b",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
      max_tokens: 2048,
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API error: ${err}`);
  }

  const data = await response.json();
  let raw: string = data.choices?.[0]?.message?.content || "";

  // Strip markdown fences and extract JSON
  raw = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  const match = raw.match(/\{[\s\S]*\}/);
  if (match) raw = match[0];

  try {
    return JSON.parse(raw) as EligibilityResult;
  } catch {
    throw new Error("Failed to parse eligibility response from AI. Please try again.");
  }
}

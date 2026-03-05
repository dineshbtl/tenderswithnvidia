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

export interface ExtractedTenderFields {
  title: string;
  reference_no: string;
  description: string;
  authority_name: string;
  authority_type: string;
  state: string;
  district: string;
  estimated_value: string;
  emd_amount: string;
  tender_fee: string;
  published_date: string;
  bid_end_date: string;
  eligibility_criteria: string;
  required_turnover: string;
  required_experience_years: string;
}

/**
 * Uses Groq AI to extract all structured tender fields from raw document text.
 */
export async function extractTenderFields(
  text: string
): Promise<ExtractedTenderFields> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey || apiKey === "your-groq-api-key-here") throw new Error("GROQ_KEY_MISSING");

  const truncated = text.length > 14000 ? text.slice(0, 14000) + "\n\n[Document truncated]" : text;

  const prompt = `You are an expert government procurement data extractor. Extract the following fields from the tender document text below.

TEXT:
${truncated}

Respond ONLY with a valid JSON object. All values must be strings. Rules:
- "title": Full official tender/work name.
- "reference_no": Tender reference/NIT/e-bid number.
- "description": 2-4 sentence summary of the tender's scope.
- "authority_name": Issuing authority / department name.
- "authority_type": Type of authority (e.g. State Government, PSU, Municipal Corporation).
- "state": Indian state name (full name, e.g. "Maharashtra"). Empty string if unknown.
- "district": District name if mentioned, else "".
- "estimated_value": Contract value in RUPEES as plain number string (no ₹, no commas). E.g. "30000000" for ₹3 Cr. Empty if not found.
- "emd_amount": EMD/bid security in rupees as plain number string. Empty if not found.
- "tender_fee": Document fee in rupees as plain number string. Empty if not found.
- "published_date": Publication date in YYYY-MM-DD format. Empty if not found.
- "bid_end_date": Bid submission deadline in YYYY-MM-DD format. Empty if not found.
- "eligibility_criteria": Full eligibility/qualification criteria text. Include all points.
- "required_turnover": Minimum annual turnover in rupees as plain number string. Empty if not found.
- "required_experience_years": Minimum years of experience as plain number string. Empty if not found.

Return ONLY the JSON object, no markdown, no extra text:
{"title":"","reference_no":"","description":"","authority_name":"","authority_type":"","state":"","district":"","estimated_value":"","emd_amount":"","tender_fee":"","published_date":"","bid_end_date":"","eligibility_criteria":"","required_turnover":"","required_experience_years":""}`;

  const response = await groqFetch(apiKey, {
    model: "llama-3.3-70b-versatile",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.1,
    max_tokens: 3000,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API error: ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";
  const cleaned = cleanJsonResponse(raw);

  try {
    return JSON.parse(cleaned) as ExtractedTenderFields;
  } catch (err) {
    console.error("AI JSON Parse Error:", err, "Raw:", raw);
    throw new Error("Failed to parse tender fields from AI. Please try again.");
  }
}

/**
 * Robustly cleans AI-generated JSON strings by stripping markdown,
 * comments, and fixing trailing commas.
 */
function cleanJsonResponse(raw: string): string {
  let cleaned = raw
    .replace(/```json/gi, "")
    .replace(/```/g, "")
    .replace(/\/\*[\s\S]*?\*\/|([^:]|^)\/\/.*$/gm, "") // Strip comments
    .trim();

  const match = cleaned.match(/\{[\s\S]*\}/);
  if (match) cleaned = match[0];

  // Fix trailing commas: [1,2,] -> [1,2] and {"a":1,} -> {"a":1}
  cleaned = cleaned.replace(/,\s*([\}\]])/g, "$1");

  return cleaned;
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
 * Wraps a Groq API fetch with automatic retry on rate-limit (429) errors.
 * Parses the "try again in X.XXs" from the error body and waits accordingly.
 */
async function groqFetch(
  apiKey: string,
  body: object,
  maxRetries = 3
): Promise<Response> {
  const url = "https://api.groq.com/openai/v1/chat/completions";
  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };

  for (let attempt = 0; attempt < maxRetries; attempt++) {
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body) });

    if (response.status !== 429) return response;

    // Parse wait time from the error message: "try again in 4.89s"
    const errText = await response.text();
    const match = errText.match(/try again in ([\d.]+)s/i);
    const waitMs = match ? Math.ceil(parseFloat(match[1]) * 1000) + 500 : 6000;

    if (attempt < maxRetries - 1) {
      await new Promise((r) => setTimeout(r, waitMs));
    } else {
      throw new Error(`Groq API error: ${errText}`);
    }
  }

  throw new Error("Groq API: max retries exceeded.");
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

  const prompt = `You are an expert procurement analyst. Analyze the following tender document and produce a structured "Tender Anatomy Audit Report".

Document: "${fileName}"

TEXT:
${truncated}

Respond ONLY with a JSON object in this exact format (no markdown, no extra text):
{
  "sections": [
    {
      "title": "Synopsis",
      "content": "TENDER NAME: ...\nDEPARTMENT: ...\nMINISTRY / AUTHORITY: ...\nREFERENCE NUMBER: ...\nISSUE DATE: ...\nEMD VALUE: ...\nCOMPLETION PERIOD: ...\nWEBSITE: ...\nOFFICIAL CONTACT: ..."
    },
    {
      "title": "Key Dates",
      "content": "Publication Date — ...\nBid Submission Deadline — ...\nPre-Bid Conference — ...\nTechnical Bid Opening — ...\n[add any other relevant dates found]"
    },
    {
      "title": "Scope of Work",
      "content": "Detailed description of what the selected agency must deliver, including key activities, deliverables, and maintenance obligations."
    },
    {
      "title": "Eligibility — Financial",
      "content": "• Annual Turnover: ...\n• Net Worth: ...\n• [any other financial criteria found]"
    },
    {
      "title": "Eligibility — Legal & Compliance",
      "content": "• Company registration requirement\n• Years of existence\n• GST / PAN requirement\n• Blacklist clause\n• [any other legal criteria found]"
    },
    {
      "title": "Eligibility — Technical",
      "content": "• Experience requirement 1\n• Experience requirement 2\n• Required certifications (ISO, CMMI, etc.)\n• Minimum staff / technical employees\n• [any other technical criteria found]"
    },
    {
      "title": "Equipment & Specifications",
      "content": "List of equipment/devices required with quantities and key technical specs as bullet points. If not applicable, write 'Not specified.'"
    }
  ]
}

Rules:
- For Synopsis, extract real values from the document; use "Not specified" if a field is absent.
- For Key Dates, list every date event found, one per line in "Event — Date/Time" format.
- For Eligibility sections, use bullet points (•) for each criterion. If a category has no criteria, write "Not specified."
- For Equipment & Specifications, list each item with quantity and key specs.
- Do not include any text outside the JSON.
- Do not truncate or abbreviate content — extract all available detail.`;

  const response = await groqFetch(apiKey, {
    model: "llama-3.3-70b-versatile",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
    max_tokens: 3500,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API error: ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";
  const cleaned = cleanJsonResponse(raw);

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
/**
 * Summarizes a company document (MOA, PAN, MSME cert, etc.) as a free-form
 * text — no fixed sections, just a comprehensive summary of the whole document.
 * Stored as a single section so it stays compatible with the eligibility check prompt.
 */
export async function summarizeCompanyDocument(
  text: string,
  fileName: string
): Promise<TenderSummary> {
  const apiKey = import.meta.env.VITE_GROQ_API_KEY;
  if (!apiKey || apiKey === "your-groq-api-key-here") {
    throw new Error("GROQ_KEY_MISSING");
  }

  // Truncate very long documents to avoid token limits
  const truncated = text.length > 12000 ? text.slice(0, 12000) + "\n\n[Document truncated for summary]" : text;

  const prompt = `You are an expert document analyst. Summarize the following company document comprehensively.

Document: "${fileName}"

TEXT:
${truncated}

Write a thorough, free-form summary (150–300 words) that captures:
- What type of document this is
- All key facts, numbers, dates, names, registration numbers, amounts, categories, and any other important details found in the document
- Any conditions, validities, or limitations mentioned

Respond ONLY with a JSON object in this exact format (no markdown, no extra text):
{ "sections": [{ "title": "Document Summary", "content": "your full summary here" }] }`;

  const response = await groqFetch(apiKey, {
    model: "llama-3.3-70b-versatile",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
    max_tokens: 1024,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API error: ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";

  const cleaned = cleanJsonResponse(raw);

  try {
    const parsed = JSON.parse(cleaned) as TenderSummary;
    if (parsed.sections?.length) return { ...parsed, raw };
  } catch { /* fall through */ }

  // Fallback: wrap raw text in a single section
  return {
    raw,
    sections: [{ title: "Document Summary", content: cleaned || raw }],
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

  // Build tender summary block — focus on eligibility sections to save tokens
  const ELIGIBILITY_PRIORITY = ["Eligibility — Financial", "Eligibility — Legal & Compliance", "Eligibility — Technical", "Eligibility & Requirements"];
  const tenderBlockFull = tenderSummaries
    .map((s) => {
      // Put eligibility sections first, then others
      const sorted = [
        ...s.sections.filter((sec) => ELIGIBILITY_PRIORITY.includes(sec.title)),
        ...s.sections.filter((sec) => !ELIGIBILITY_PRIORITY.includes(sec.title)),
      ];
      return `--- Document: ${s.fileName} ---\n` + sorted.map((sec) => `[${sec.title}]\n${sec.content}`).join("\n\n");
    })
    .join("\n\n");
  // Truncate to keep within input token budget (~6k chars ≈ 1.5k tokens)
  const tenderBlock = tenderBlockFull.length > 6000
    ? tenderBlockFull.slice(0, 6000) + "\n\n[Tender summary truncated — full eligibility criteria above]"
    : tenderBlockFull;

  // Build a readable company profile block
  const companyBlock = `
Company Name: ${company.company_name || "N/A"}
Registration No: ${company.registration_no || "Not provided"}
Registration Type: ${company.registration_type || "N/A"}
PAN No: ${company.pan_no || "Not provided (check company documents)"}
GST No: ${company.gst_no || "Not provided (check company documents)"}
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

  const companyDocsRaw = companyDocSummaries?.length
    ? "\n\nCOMPANY SUPPORTING DOCUMENTS:\n" +
      // Sort: Company Profile & experience docs first (most useful for technical checks)
      [...companyDocSummaries]
        .sort((a, b) => {
          const priority = ["Company Profile", "CA Turnover Certificate", "Work Completion Certificate", "ISO Certificate"];
          const aP = priority.findIndex((p) => a.fileName.toLowerCase().includes(p.toLowerCase()) || a.fileName.toLowerCase().includes("profile"));
          const bP = priority.findIndex((p) => b.fileName.toLowerCase().includes(p.toLowerCase()) || b.fileName.toLowerCase().includes("profile"));
          return (aP === -1 ? 99 : aP) - (bP === -1 ? 99 : bP);
        })
        .map((s) => `--- ${s.fileName} ---\n` + s.sections.map((sec) => `[${sec.title}]\n${sec.content}`).join("\n\n"))
        .join("\n\n")
    : "";
  // Allow more budget for company docs since they contain key technical evidence
  const companyDocsBlock = companyDocsRaw.length > 5000
    ? companyDocsRaw.slice(0, 5000) + "\n[Company docs truncated]"
    : companyDocsRaw;

  const prompt = `You are a senior government procurement specialist in India. Analyze whether the following company is eligible to bid for this tender.

TENDER${tenderTitle ? ` (${tenderTitle})` : ""} DOCUMENTS SUMMARY:
${tenderBlock}

COMPANY PROFILE:
${companyBlock}${companyDocsBlock}

Based ONLY on what is mentioned in the tender documents, check every eligibility criterion you can find (turnover, experience, work value, MSME, certifications, licenses, contractor class, PAN, GST, registration, etc.).
IMPORTANT: If a company profile field says "check company documents", look in the COMPANY SUPPORTING DOCUMENTS section above for that information (e.g. PAN number from a PAN document summary, GST from GST certificate summary, turnover from CA certificate summary). If found there, mark it as present and note the source.
If company supporting documents are provided, use them to verify and supplement company profile claims.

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
- CRITICAL — Check company documents FIRST: Before marking any technical/experience criterion as fail, carefully read the COMPANY SUPPORTING DOCUMENTS section for specific evidence (e.g. camera counts, project sizes, client names, government organizations served). If the documents mention numbers or projects that satisfy the criterion, mark it PASS and cite the evidence in the "yours" field.
- Example: If the criterion is "150+ CCTV in Govt Organization" and the company document mentions "100,000+ cameras for Government Elections" or "674 cameras for BSF" — that clearly satisfies the criterion. Mark it PASS with the specific evidence.
- For "yours" field: Quote the actual data found in documents (e.g. "2M+ cameras installed, incl. 100K+ for Govt Elections (from Company Profile doc)") rather than just echoing the profile field.
- If a criterion is mentioned in the tender but truly cannot be found in EITHER the profile fields OR the documents, only then set pass to false and yours to "Not provided".
- If the company meets MSME criteria that relax turnover/EMD requirements, note it.
- Be concise but specific. Do not hallucinate requirements not in the tender.
- verdict is "eligible" if all checks pass, "partial" if some pass, "not-eligible" if none pass, "unknown" if no eligibility criteria found.`;

  const response = await groqFetch(apiKey, {
    model: "llama-3.3-70b-versatile",
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
    max_tokens: 3000,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`Groq API error: ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";
  const cleaned = cleanJsonResponse(raw);

  try {
    return JSON.parse(cleaned) as EligibilityResult;
  } catch (err) {
    console.error("Eligibility Parse Error:", err, "Raw:", raw);
    // Partial recovery: try to salvage verdict + summary even from a truncated response
    const verdictMatch = cleaned.match(/"verdict"\s*:\s*"(eligible|partial|not-eligible|unknown)"/);
    const summaryMatch = cleaned.match(/"summary"\s*:\s*"([^"]+)"/);
    const checksMatches = [...cleaned.matchAll(/\{[^{}]*"criterion"[^{}]*\}/g)];
    
    if (verdictMatch) {
      return {
        verdict: verdictMatch[1] as EligibilityResult["verdict"],
        summary: summaryMatch?.[1] ?? "Assessment partially completed — response was truncated.",
        checks: checksMatches.map((m) => {
          try { return JSON.parse(m[0]); } catch { return null; }
        }).filter(Boolean) as EligibilityCheck[],
      };
    }
    throw new Error("Failed to parse eligibility response from AI. Please try again.");
  }
}

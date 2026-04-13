import * as pdfjsLib from "pdfjs-dist";
import PdfWorkerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import mammoth from "mammoth";
import * as XLSX from "xlsx";
import { getLLMConfig, llmChat } from "./llmClient";

// Use the locally bundled worker (served by Vite) — no CDN required
pdfjsLib.GlobalWorkerOptions.workerSrc = PdfWorkerUrl;

/**
 * Extracts all text from a PDF given its binary data.
 */
export function extractPdfFromArrayBuffer(arrayBuffer: ArrayBuffer): Promise<string> {
  return (async () => {
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      try {
        const page = await pdf.getPage(i);
        const content = await page.getTextContent();
        const pageText = content.items
          .map((item) => ("str" in item ? item.str : ""))
          .join(" ");
        pages.push(pageText);
      } catch (e) {
        console.warn(`[pdfjs] Failed to read page ${i}:`, e);
      }
    }
    
    let fullText = pages.join("\n\n");
    
    // ── RESCUE MODE: Fallback if standard extraction found almost nothing ──
    if (fullText.trim().length < 50) {
      console.warn(`[pdfjs] Rescue Mode triggered for "${pdf.numPages}" pages (found only ${fullText.length} chars). Scanning raw binary...`);
      const rescueText = await extractDocBinaryText(arrayBuffer);
      if (rescueText.length > fullText.length) {
        console.log(`[pdfjs] Rescue Mode succeeded: extracted ${rescueText.length} chars via binary scan.`);
        fullText = rescueText;
      }
    }

    console.log(`[pdfjs] Total chars extracted: ${fullText.length}`);
    return fullText;
  })();
}

/**
 * Extracts all text from a PDF at the given URL.
 * Returns the full extracted text (all pages concatenated).
 */
export async function extractPdfText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch PDF: ${response.statusText}`);
  const arrayBuffer = await response.arrayBuffer();
  return extractPdfFromArrayBuffer(arrayBuffer);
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
 * Extracts text from an Excel file (.xls or .xlsx) at the given URL.
 * Each sheet is dumped as CSV-like text with a "Sheet: Name" header for the LLM.
 */
export async function extractExcelText(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Failed to fetch Excel file: ${response.statusText}`);
  const arrayBuffer = await response.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const parts: string[] = [];
  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false, strip: true });
    if (csv.trim()) parts.push(`Sheet: ${sheetName}\n${csv}`);
  }
  if (!parts.length) throw new Error("Excel file has no readable sheets or data.");
  return parts.join("\n\n");
}

/**
 * Extracts document text from binary data (when fetch fails or data is already loaded).
 * Use when public_url fetch returns 400/403 (e.g. Supabase storage with restricted access).
 */
// export async function extractDocumentTextFromBuffer(
//   arrayBuffer: ArrayBuffer,
//   fileName: string
// ): Promise<string> {
//   const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
//   if (ext === "pdf") return extractPdfFromArrayBuffer(arrayBuffer);
//   if (ext === "docx") {
//     const result = await mammoth.extractRawText({ arrayBuffer });
//     return result.value;
//   }
//   if (ext === "doc") return extractDocBinaryText(arrayBuffer);
//   if (ext === "xls" || ext === "xlsx") {
//     const workbook = XLSX.read(arrayBuffer, { type: "array" });
//     const parts: string[] = [];
//     for (const sheetName of workbook.SheetNames) {
//       const sheet = workbook.Sheets[sheetName];
//       if (!sheet) continue;
//       const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false, strip: true });
//       if (csv.trim()) parts.push(`Sheet: ${sheetName}\n${csv}`);
//     }
//     if (!parts.length) throw new Error("Excel file has no readable sheets or data.");
//     return parts.join("\n\n");
//   }
//   throw new Error(`UNSUPPORTED_TYPE:${ext.toUpperCase()}`);
// }


export interface ExtractionResult {
  text: string;
  tables?: Array<{ caption: string; data: string[][] }>;
  pages?: number;
}

/**
 * Detects if a PDF is scanned (image-based) or a text document.
 * Returns true if scanned, false if text-based.
 */
export async function isPdfScanned(arrayBuffer: ArrayBuffer): Promise<boolean> {
  try {
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    // Check first 3 pages (or fewer if document is shorter)
    const numPagesToCheck = Math.min(pdf.numPages, 3);
    let totalTextChars = 0;

    for (let i = 1; i <= numPagesToCheck; i++) {
      const page = await pdf.getPage(i);
      const content = await page.getTextContent();
      totalTextChars += content.items.reduce((acc, item) => acc + (("str" in item) ? item.str.length : 0), 0);
    }

    const avgChars = totalTextChars / numPagesToCheck;
    console.log(`[PDF Detection] "${numPagesToCheck}" pages checked. Avg chars/page: ${avgChars.toFixed(0)}`);
    
    // Threshold: 100 characters per page. 
    // Digitally created PDFs usually have thousands.
    // If it's exactly 0, we might have a locked PDF or weird encoding.
    if (totalTextChars === 0) {
      console.warn(`[PDF Detection] ZERO text found via standard reader. PDF might be a "print-to-image" scan or have non-standard encoding.`);
    }

    return avgChars < 100;
  } catch (err) {
    console.warn("[PDF Detection] Failed to analyze PDF, assuming scanned:", err);
    return true; 
  }
}

/**
 * Extracts document text from binary data with intelligent routing:
 * - PDFs: Detect if scanned vs text. Route to Docling (OCR) or pdfjs (Extraction).
 * - DOCX/DOC/XLSX: Use existing extractors.
 * 
 * @param arrayBuffer - Raw file bytes
 * @param fileName - Original filename
 * @param onProgress - Optional callback for progress (0-100)
 * @returns Promise<string> - Extracted text content
 */
export async function extractDocumentTextFromBuffer(
  arrayBuffer: ArrayBuffer,
  fileName: string,
  onProgress?: (progress: number) => void
): Promise<ExtractionResult> {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  
  // ═══════════════════════════════════════════════════
  // PDF: Try Docling first, then fallback to pdfjs
  // ═══════════════════════════════════════════════════
  if (ext === "pdf") {
    onProgress?.(5);
    // ⚠ CRITICAL: pdfjsLib.getDocument transfers (detaches) the ArrayBuffer.
    // We must pass a clone (slice) to isPdfScanned so the original remains usable.
    const scanned = await isPdfScanned(arrayBuffer.slice(0));
    
    // ═══════════════════════════════════════════════════
    // PATH A: SCANNED / IMAGE-BASED → Hit Docling OCR API
    // ═══════════════════════════════════════════════════
    if (scanned) {
      console.log(`[Router] Detect scanned PDF: "${fileName}" → Routing to Docling OCR`);
      try {
        onProgress?.(10);
        const blob = new Blob([arrayBuffer.slice(0)], { type: 'application/pdf' });
        const file = new File([blob], fileName, { type: 'application/pdf' });
        
        const doclingResult = await extractTextWithDocling(file, (progress) => {
          const mapped = 10 + Math.round(progress * 0.8);
          onProgress?.(mapped);
        });
        
        onProgress?.(100);
        return {
          text: doclingResult.text,
          tables: doclingResult.tables,
          pages: doclingResult.pages
        };
      } catch (doclingErr) {
        console.warn('[Router] Docling failed, falling back to pdfjs:', doclingErr);
      }
    } else {
      console.log(`[Router] Detect text-based PDF: "${fileName}" → Routing to pdfjs Extraction`);
    }
    
    // ═══════════════════════════════════════════════════
    // PATH B: TEXT-BASED or DOCLING FALLBACK → Use pdfjs
    // ═══════════════════════════════════════════════════
    try {
      onProgress?.(20);
      const text = await extractPdfFromArrayBuffer(arrayBuffer);
      onProgress?.(100);
      
      if (text.trim().length > 50) {
        return { text };
      }
      throw new Error('Insufficient text extracted via pdfjs');
    } catch (pdfjsErr) {
      console.error('[Router] Standard extraction also failed:', pdfjsErr);
      throw new Error(`Failed to extract text from "${fileName}". The document may be empty or secured.`);
    }
  }
  
  // ═══════════════════════════════════════════════════
  // DOCX: Use mammoth
  // ═══════════════════════════════════════════════════
  if (ext === "docx") {
    try {
      const result = await mammoth.extractRawText({ arrayBuffer });
      onProgress?.(100);
      
      if (!result.value?.trim()) {
        throw new Error('mammoth returned empty text');
      }
      
      console.log(`✓ mammoth extracted ${result.value.length} chars from ${fileName}`);
      return { text: result.value };
    } catch (err) {
      console.error('❌ mammoth failed for', fileName, err);
      throw new Error(`Failed to extract text from DOCX "${fileName}": ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
  
  // ═══════════════════════════════════════════════════
  // DOC (legacy): Binary extraction with fallback
  // ═══════════════════════════════════════════════════
  if (ext === "doc") {
    try {
      onProgress?.(30);
      const text = await extractDocBinaryText(arrayBuffer);
      onProgress?.(100);
      
      console.log(`✓ extractDocBinaryText extracted ${text.length} chars from ${fileName}`);
      return { text };
    } catch (err) {
      console.error('❌ extractDocBinaryText failed for', fileName, err);
      throw new Error(`Failed to extract text from DOC "${fileName}": ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
  
  // ═══════════════════════════════════════════════════
  // XLSX/XLS: Use xlsx library
  // ═══════════════════════════════════════════════════
  if (ext === "xlsx" || ext === "xls") {
    try {
      onProgress?.(30);
      const workbook = XLSX.read(arrayBuffer, { type: "array" });
      const parts: string[] = [];
      
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (!sheet) continue;
        
        const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false, strip: true });
        if (csv.trim()) {
          parts.push(`Sheet: ${sheetName}\n${csv}`);
        }
      }
      
      onProgress?.(100);
      
      if (!parts.length) {
        throw new Error('No readable sheets found');
      }
      
      const result = parts.join("\n\n");
      console.log(`✓ xlsx extracted ${result.length} chars from ${fileName} (${workbook.SheetNames.length} sheets)`);
      return { text: result };
    } catch (err) {
      console.error('❌ xlsx extraction failed for', fileName, err);
      throw new Error(`Failed to extract text from Excel "${fileName}": ${err instanceof Error ? err.message : 'Unknown error'}`);
    }
  }
  
  // ═══════════════════════════════════════════════════
  // Unsupported format
  // ═══════════════════════════════════════════════════
  throw new Error(`UNSUPPORTED_TYPE:${ext.toUpperCase()}`);
}

/**
 * Dispatcher — picks the right extractor based on file extension.
 * Supports PDF (.pdf), Word (.docx, .doc), and Excel (.xls, .xlsx).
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
  if (ext === "xls" || ext === "xlsx") return extractExcelText(url);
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
  getLLMConfig(); // throw if not configured (Groq key missing or invalid)

  // Smart Truncation: Take first 10k and last 5k characters. 
  // Tender details are often at the start (NIT) or end (deadlines/signatures).
  // Smart Truncation: Head 7k + Tail 3k (Llama 3 works better with tighter, focused context)
  const limitHead = 7000;
  const limitTail = 3000;
  let truncated = text;
  
  if (text.length > (limitHead + limitTail)) {
    truncated = text.slice(0, limitHead) + 
                "\n\n[... content truncated for processing ...]\n\n" + 
                text.slice(-limitTail);
  }

  const prompt = `Extract the following tender details from the text below. 
If a value is not explicitly found, use an empty string.

TEXT:
${truncated}

Output MUST be a JSON object with these fields:
- "title": Full official tender name.
- "reference_no": Tender number/NIT number.
- "description": 2-3 sentence summary.
- "authority_name": Issuing department.
- "authority_type": Type of authority.
- "state": Indian state.
- "district": District name.
- "estimated_value": Number string (no commas).
- "emd_amount": Number string.
- "tender_fee": Number string.
- "published_date": YYYY-MM-DD.
- "bid_end_date": YYYY-MM-DD.
- "eligibility_criteria": Full qualification criteria points.
- "required_turnover": Number string.
- "required_experience_years": Number string.

Respond with the JSON object:
{"title":"","reference_no":"","description":"","authority_name":"","authority_type":"","state":"","district":"","estimated_value":"","emd_amount":"","tender_fee":"","published_date":"","bid_end_date":"","eligibility_criteria":"","required_turnover":"","required_experience_years":""}`;

  console.log(`[AI Extraction] Sending ${truncated.length} chars to AI...`);

  const response = await llmChat({
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2, // Increased from 0 to avoid model stagnation/empty responses
    max_tokens: 2000,
  });

  if (!response.ok) {
    const err = await response.text();
    console.error("[AI Extraction] LLM API error:", err);
    throw new Error(`LLM API error (fields): ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";
  const finishReason = data.choices?.[0]?.finish_reason || "unknown";
  
  console.log(`[AI Extraction] Finish Reason: ${finishReason}`);
  
  if (!raw.trim()) {
    console.error("[AI Extraction] LLM returned empty response. Finish reason:", finishReason);
    throw new Error("AI returned an empty response. This can happen with complex documents or safety filters. Please try again or edit fields manually.");
  }

  const cleaned = cleanJsonResponse(raw);

  try {
    return JSON.parse(cleaned) as ExtractedTenderFields;
  } catch (err) {
    console.error("AI JSON Parse Error:", err, "Raw Output:", raw, "Cleaned Output:", cleaned);
    throw new Error("Failed to parse tender fields from AI. The document structure might be too complex.");
  }
}

/**
 * Robustly cleans AI-generated JSON strings by stripping markdown,
 * comments, and fixing trailing commas.
 */
function cleanJsonResponse(raw: string): string {
  let cleaned = raw.trim();

  // 1. Strip markdown code flags
  cleaned = cleaned.replace(/```json/gi, "").replace(/```/g, "");

  // 2. Strip comments (single line // and multi-line /* */)
  cleaned = cleaned.replace(/\/\*[\s\S]*?\*\/|([^:]|^)\/\/.*$/gm, "");

  // 3. Robustly find the JSON object block (first { to last })
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  
  if (start === -1 || end === -1) {
    console.warn("[JSON Clean] No braces found in raw output:", raw);
    return cleaned; // Fallback to raw (likely to fail parse but let caller handle)
  }

  cleaned = cleaned.substring(start, end + 1);

  // Fix trailing commas: [1,2,] -> [1,2] and {"a":1,} -> {"a":1}
  cleaned = cleaned.replace(/,\s*([\}\]])/g, "$1");

  // Fix unescaped newlines inside string values (common LLM output error)
  cleaned = repairJsonStrings(cleaned);

  return cleaned;
}

/**
 * Replaces literal newlines inside JSON string values with spaces so JSON.parse can succeed.
 * Walks the string and when inside a double-quoted value, replaces newlines/tabs with space.
 */
function repairJsonStrings(json: string): string {
  let out = "";
  let i = 0;
  let inString = false;
  let escape = false;

  while (i < json.length) {
    const c = json[i];
    if (escape) {
      out += c;
      escape = false;
      i++;
      continue;
    }
    if (c === "\\" && inString) {
      out += c;
      escape = true;
      i++;
      continue;
    }
    if (!inString) {
      out += c;
      if (c === '"') inString = true;
      i++;
      continue;
    }
    if (c === '"') {
      out += c;
      inString = false;
      i++;
      continue;
    }
    if (c === "\n" || c === "\r" || c === "\t") {
      out += c === "\t" ? " " : " ";
      i++;
      continue;
    }
    out += c;
    i++;
  }
  return out;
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
 * Sends extracted text to the configured LLM (Groq or Ollama) and returns a structured tender summary.
 */
export async function summarizeDocument(
  text: string,
  fileName: string
): Promise<TenderSummary> {
  getLLMConfig(); // throw if not configured

  // Smart Truncation for Summary: Head 6k + Tail 4k
  const limitHead = 6000;
  const limitTail = 4000;
  let truncated = text;
  
  if (text.length > (limitHead + limitTail)) {
    truncated = text.slice(0, limitHead) + 
                "\n\n[... content truncated for processing ...]\n\n" + 
                text.slice(-limitTail);
  }

  const prompt = `Analyze the following tender document and produce a structured "Tender Anatomy Audit Report".

Document: "${fileName}"

TEXT:
${truncated}

Provide a JSON object in this format:
{
  "sections": [
    {
      "title": "Synopsis",
      "content": "TENDER NAME: ...\nDEPARTMENT: ...\nMINISTRY / AUTHORITY: ...\nREFERENCE NUMBER: ...\nISSUE DATE: ...\nEMD VALUE: ...\nESTIMATED CONTRACT VALUE (ECV): ...\nCOMPLETION PERIOD: ...\nWEBSITE: ...\nOFFICIAL CONTACT: ..."
    },
    {
      "title": "Key Dates",
      "content": "Event — Date/Time\n[list all dates found]"
    },
    {
      "title": "Scope of Work & Coverage",
      "content": "Detailed deliverables, spare parts inclusion policy, and technical coverage (e.g., cameras, NVRs, Network, Storage)."
    },
    {
      "title": "SLA & Penalties",
      "content": "Uptime metrics (e.g., 99%), response time limits, penalties for delays or downtime, risks, blacklisting conditions."
    },
    { "title": "Eligibility — Financial", "content": "• explicit numeric turnover/networth..." },
    { "title": "Eligibility — Legal & Compliance", "content": "• mandatory document checklist (GST, PAN, PF, etc.)..." },
    { "title": "Eligibility — Technical", "content": "• exact manpower structure/count, OEM constraints, certs..." },
    { "title": "Equipment & Specifications", "content": "detailed subsystem lists and specific equipment quantities..." }
  ]
}

Respond with only the JSON structure.`;

  const response = await llmChat({
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
    max_tokens: 3000,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`LLM API error: ${err}`);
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
  getLLMConfig(); // throw if not configured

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

  const response = await llmChat({
    messages: [{ role: "user", content: prompt }],
    temperature: 0,
    max_tokens: 1024,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`LLM API error: ${err}`);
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
  pass: boolean | "unknown";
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
  rawTenderText: string,
  tenderSummaries: { fileName: string; sections: SummarySection[] }[],
  company: Record<string, unknown>,
  tenderTitle?: string,
  companyDocSummaries?: { fileName: string; sections: SummarySection[] }[]
): Promise<EligibilityResult> {
  getLLMConfig(); // throw if not configured

  if (!tenderSummaries.length) {
    throw new Error("NO_SUMMARIES");
  }

  // Build tender summary block — focus on eligibility sections to save tokens
  const ELIGIBILITY_PRIORITY = ["Eligibility — Financial", "Eligibility — Legal & Compliance", "Eligibility — Technical", "Eligibility & Requirements"];
  // Build a summary block from summarized docs
  const summariesBlock = tenderSummaries
    .map((s) => {
      const sorted = [
        ...s.sections.filter((sec) => ELIGIBILITY_PRIORITY.includes(sec.title)),
        ...s.sections.filter((sec) => !ELIGIBILITY_PRIORITY.includes(sec.title)),
      ];
      return `--- Document Summary: ${s.fileName} ---\n` + sorted.map((sec) => `[${sec.title}]\n${sec.content}`).join("\n\n");
    })
    .join("\n\n");

  // Include raw text for deep evidence (truncated to 15k to fit safely in the context window without causing timeouts)
  const MAX_RAW = 15000;
  const rawBlock = rawTenderText.length > MAX_RAW 
    ? rawTenderText.slice(0, MAX_RAW) + "\n\n[Raw text truncated...]"
    : rawTenderText;

  const tenderBlock = `
CORE ANALYSIS:
${summariesBlock}

FULL DOCUMENT TEXT (FOR EVIDENCE):
${rawBlock}
`.trim();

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
  // Reduced company docs budget to 4k
  const companyDocsBlock = companyDocsRaw.length > 4000
    ? companyDocsRaw.slice(0, 4000) + "\n[Company docs truncated]"
    : companyDocsRaw;

  const prompt = `You are a senior government procurement specialist in India. Analyze whether the following company is eligible to bid for this tender.

TENDER${tenderTitle ? ` (${tenderTitle})` : ""} DOCUMENTS SUMMARY:
${tenderBlock}

COMPANY PROFILE:
${companyBlock}${companyDocsBlock}

Based ONLY on what is mentioned in the tender documents, check every eligibility criterion you can find (turnover, experience, work value, MSME, certifications, licenses, contractor class, PAN, GST, registration, etc.).
IMPORTANT: If a company profile field says "check company documents", look in the COMPANY SUPPORTING DOCUMENTS section above for that information (e.g. PAN number from a PAN document summary, GST from GST certificate summary, turnover from CA certificate summary). If found there, mark it as present and note the source.
If company supporting documents are provided, use them to verify and supplement company profile claims.

Respond with ONLY a valid JSON object. No markdown code blocks, no explanation, no text before or after.
Format:
{"verdict":"eligible|partial|not-eligible|unknown","summary":"1-2 sentence assessment","checks":[{"criterion":"Name","required":"Requirement","yours":"Company value","pass":true,"note":"Short note"}]}
Each string value must be on one line. Use spaces not newlines inside strings. Escape any quotes in strings with backslash.

Rules:
- MUST extract criteria for EMD (Earnest Money Deposit), Processing Fees, OEM/Dealer status, and specific technical certificates if they appear in the CORE ANALYSIS.
- Only include criteria actually mentioned in the tender documents.
- CRITICAL: If you find a requirement topic (like Turnover or Experience) but the document DOES NOT specify a minimum numeric value or threshold, set pass to "unknown" and required to "Not specified in excerpt".
- Only set pass to false if there is a clear mismatch (e.g. required 5 years, company has 2) or a required document is missing.
- verdict is "eligible" if all checks pass, "partial" if some pass (or unknown), "not-eligible" if none pass, "unknown" if no criteria found.`;

  const response = await llmChat({
    messages: [{ role: "user", content: prompt }],
    temperature: 0,
    max_tokens: 4096,
  });

  if (!response.ok) {
    const err = await response.text();
    throw new Error(`LLM API error: ${err}`);
  }

  const data = await response.json();
  const raw: string = data.choices?.[0]?.message?.content || "";
  
  // Guard against empty AI responses (common in timeouts or huge context overloads)
  if (!raw.trim()) {
    console.warn("[Eligibility] AI returned an empty response. Returning unknown verdict.");
    return {
      verdict: "unknown",
      summary: "The AI returned an empty response, likely due to document size or processing timeout. Please re-run the check manually from the details page.",
      checks: []
    };
  }

  let parsed: EligibilityResult | null = null;

  // Try parsing the raw output directly
  try {
    parsed = JSON.parse(raw.trim()) as EligibilityResult;
    if (parsed?.verdict && Array.isArray(parsed.checks)) return parsed;
  } catch { /* fall through to cleaning */ }

  const cleaned = cleanJsonResponse(raw);
  if (!cleaned.trim()) {
    return {
      verdict: "unknown",
      summary: "The AI response contained no valid JSON structure. Manual review is recommended.",
      checks: []
    };
  }

  try {
    parsed = JSON.parse(cleaned) as EligibilityResult;
    if (parsed?.verdict && Array.isArray(parsed.checks)) return parsed;
  } catch (err) {
    console.error("Eligibility Parse Error:", err, "Raw:", raw.slice(0, 100) + "...");
    
    const verdictMatch = cleaned.match(/"verdict"\s*:\s*"(eligible|partial|not-eligible|unknown)"/);
    const summaryMatch = cleaned.match(/"summary"\s*:\s*"((?:[^"\\]|\\.)*)"/);
    let checks: EligibilityCheck[] = [];

    const simpleMatches = [...cleaned.matchAll(/\{\s*"criterion"\s*:\s*"([^"]*)"\s*,\s*"required"\s*:\s*"([^"]*)"\s*,\s*"yours"\s*:\s*"([^"]*)"\s*,\s*"pass"\s*:\s*(true|false|"unknown")(?:\s*,\s*"note"\s*:\s*"([^"]*)")?\s*\}/g)];
    if (simpleMatches.length > 0) {
      checks = simpleMatches.map((m) => ({
        criterion: m[1],
        required: m[2],
        yours: m[3],
        pass: m[4] === "true" ? true : m[4] === "false" ? false : "unknown",
        note: m[5] || undefined,
      }));
    } else {
      const checksStart = cleaned.indexOf('"checks"');
      if (checksStart >= 0) {
        const arrayStart = cleaned.indexOf("[", checksStart);
        if (arrayStart >= 0) {
          let depth = 0;
          let objStart = -1;
          for (let i = arrayStart; i < cleaned.length; i++) {
            const c = cleaned[i];
            if (c === "{") {
              if (depth === 0) objStart = i;
              depth++;
            } else if (c === "}") {
              depth--;
              if (depth === 0 && objStart >= 0) {
                const objStr = cleaned.slice(objStart, i + 1);
                try {
                  const checkParsed = JSON.parse(objStr) as EligibilityCheck;
                  if (checkParsed.criterion && (typeof checkParsed.pass === "boolean" || checkParsed.pass === "unknown")) checks.push(checkParsed);
                } catch { /* skip malformed */ }
                objStart = -1;
              }
            } else if (c === "]") break;
          }
        }
      }
    }

    if (verdictMatch) {
      return {
        verdict: verdictMatch[1] as EligibilityResult["verdict"],
        summary: (summaryMatch?.[1] ?? "Assessment partially recovered from malformed output.").replace(/\\n/g, "\n"),
        checks,
      };
    }
    
    // Final fallback: return a valid but unknown result instead of crashing
    return {
      verdict: "unknown",
      summary: "AI response failed validation. Please manually verify requirements.",
      checks: []
    };
  }
  
  // unreachable but for TS
  return { verdict: "unknown", summary: "Unknown error in parsing logic.", checks: [] };
}



/**
 * Calls the local Docling OCR service to extract structured content.
 */
export async function extractTextWithDocling(
  file: File,
  onProgress?: (progress: number) => void
): Promise<{
  text: string;
  structured: any;
  tables: Array<{ caption: string; data: string[][] }>;
  pages: number;
}> {
  const formData = new FormData();
  formData.append('file', file);

  onProgress?.(10);
  console.log(`[Docling] Starting OCR for "${file.name}"...`);

  // ── Step 0: Connectivity Probe (DECISIVE) ──
  try {
    const probeController = new AbortController();
    const probeTimeout = setTimeout(() => probeController.abort(), 3000);
    
    const probe = await fetch('/ocr-api/health', { 
      method: 'GET', 
      signal: probeController.signal 
    });
    
    clearTimeout(probeTimeout);
    if (!probe.ok) throw new Error("Health check returned status " + probe.status);
    console.log("[Docling] Health check SUCCESS. Proceesing with OCR.");
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error(`[Docling] Health check FAILED: ${msg}. Aborting OCR to prevent hang.`);
    throw new Error("Local OCR service (Docling) is not reachable on http://localhost:8000. Please ensure the server is running or provide a text-based PDF.");
  }

  const controller = new AbortController();
  const timeoutMs = 90000; // 90 second timeout for OCR
  const timeoutId = setTimeout(() => {
    controller.abort();
    console.error(`[Docling] OCR request timed out after ${timeoutMs}ms`);
  }, timeoutMs);

  try {
    console.log(`[Docling] POSTing to /ocr-api/api/ocr (Timeout: ${timeoutMs/1000}s)...`);
    const response = await fetch('/ocr-api/api/ocr', {
      method: 'POST',
      body: formData,
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    onProgress?.(50);

    if (!response.ok) {
      const errorText = await response.text();
      console.error('❌ Docling API error:', response.status, errorText);
      throw new Error(`Docling OCR failed (${response.status}): ${errorText}`);
    }

    onProgress?.(80);

    const result = await response.json();
    console.log('✅ Docling response received:', {
      textLength: result.text?.length || 0,
      tablesCount: result.tables?.length || 0,
      pages: result.pages
    });
    
    onProgress?.(100);

    return {
      text: result.text || '',
      structured: result.structured || {},
      tables: (result.tables || []).map((t: any) => ({
        caption: t.caption || '',
        data: Array.isArray(t.data) 
          ? t.data.map((row: any) => 
              Array.isArray(row) 
                ? row.map((cell: any) => {
                    // Docling returns cell objects: { "text": "...", "row_span": 1, ... }
                    if (typeof cell === 'object' && cell !== null) {
                      return cell.text || '';
                    }
                    return String(cell || '');
                  }) 
                : []
            ) 
          : []
      })),
      pages: result.pages || 1,
    };
  } catch (err) {
    console.error('❌ Docling fetch error:', err);
    throw err;
  }
}


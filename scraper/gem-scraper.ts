/**
 * GeM Bidplus Scraper
 * Scrapes CCTV-related tenders from https://bidplus.gem.gov.in/all-bids
 * Downloads bid document PDFs and secondary documents
 * Inserts tender data into Supabase
 */

import puppeteer, { type Browser, type Page } from "puppeteer";
import * as cheerio from "cheerio";
import { createClient } from "@supabase/supabase-js";
import * as fs from "fs";
import * as path from "path";
import { fileURLToPath } from "url";

// ── Config ──────────────────────────────────────────────────────────────────
const SUPABASE_URL = "http://172.30.0.200:54321";
const SUPABASE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU";

const GEM_BASE = "https://bidplus.gem.gov.in";
const ALL_BIDS_URL = `${GEM_BASE}/all-bids`;
const KEYWORD = process.argv[2] && process.argv[2].trim() !== "" ? process.argv[2] : "cctv";
const MAX_PAGES = 50; // safety cap

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DOWNLOAD_DIR = path.resolve(__dirname, "downloads");
const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// ── Types ───────────────────────────────────────────────────────────────────
interface ScrapedBid {
  bidNo: string;
  raNo: string | null;
  items: string;
  quantity: string;
  department: string;
  address: string;
  startDate: string;
  endDate: string;
  bidDocUrl: string | null;
  raDocUrl: string | null;
  corrigendumUrl: string | null;
}

// ── Helpers ─────────────────────────────────────────────────────────────────
function ensureDirExists(dir: string) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function log(msg: string) {
  const ts = new Date().toLocaleTimeString("en-IN");
  console.log(`[${ts}] ${msg}`);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

function sanitizeFilename(name: string): string {
  return name.replace(/[/\\?%*:|"<>]/g, "_").replace(/\s+/g, "_");
}

function parseGemDate(dateStr: string): string | null {
  // Format: "09-03-2026 12:00 PM"
  if (!dateStr) return null;
  const cleaned = dateStr.trim();
  const match = cleaned.match(
    /(\d{2})-(\d{2})-(\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)/i
  );
  if (!match) return null;

  const [, day, month, year, hourStr, minute, ampm] = match;
  let hour = parseInt(hourStr);
  if (ampm.toUpperCase() === "PM" && hour !== 12) hour += 12;
  if (ampm.toUpperCase() === "AM" && hour === 12) hour = 0;

  return `${year}-${month}-${day}T${String(hour).padStart(2, "0")}:${minute}:00`;
}

// ── Scrape bid listing page ─────────────────────────────────────────────────
function parseBidsFromHtml(html: string): ScrapedBid[] {
  const $ = cheerio.load(html);
  const bids: ScrapedBid[] = [];

  // Each bid is in a div inside #pagi_content
  // The bid cards are bordered divs containing bid info
  $(".bid_no_hover").each((_, bidLink) => {
    const $link = $(bidLink);
    const bidNoText = $link.text().trim();
    const docHref = $link.attr("href") || "";

    // Find the parent card container
    let $card = $link.closest(".border.block");
    if ($card.length === 0) $card = $link.closest("div[id^='bid']");
    if ($card.length === 0) $card = $link.parent().parent().parent();

    // Extract items
    let items = "";
    $card.find('a[href*="catalogue"]').each((_, el) => {
      const txt = $(el).text().trim();
      if (txt) items += (items ? ", " : "") + txt;
    });
    if (!items) {
      // fallback: find text after "Items:"
      const cardText = $card.text();
      const itemsMatch = cardText.match(/Items:\s*(.+?)(?:Quantity:|Department)/s);
      if (itemsMatch) items = itemsMatch[1].trim();
    }

    // Quantity
    const qtyMatch = $card.text().match(/Quantity:\s*(\d+)/);
    const quantity = qtyMatch ? qtyMatch[1] : "";

    // Department
    const deptMatch = $card
      .text()
      .match(/Department Name And Address:\s*(.+?)(?:Start Date:|$)/s);
    let department = "";
    let address = "";
    if (deptMatch) {
      const lines = deptMatch[1]
        .trim()
        .split("\n")
        .map((l: string) => l.trim())
        .filter(Boolean);
      department = lines[0] || "";
      address = lines.slice(1).join(", ");
    }

    // Dates
    const startMatch = $card.text().match(/Start Date:\s*(.+?)(?:End Date:|$)/s);
    const endMatch = $card.text().match(/End Date:\s*(.+?)$/m);
    const startDate = startMatch ? startMatch[1].trim() : "";
    const endDate = endMatch ? endMatch[1].trim() : "";

    // RA No
    let raNo: string | null = null;
    let raDocUrl: string | null = null;
    $card.find('a[href*="showradocument"]').each((_, el) => {
      raNo = $(el).text().trim();
      raDocUrl = $(el).attr("href") || null;
      if (raDocUrl && !raDocUrl.startsWith("http")) {
        raDocUrl = GEM_BASE + raDocUrl;
      }
    });

    // Build full doc URL
    let bidDocUrl: string | null = null;
    if (docHref) {
      if (docHref.startsWith("http")) bidDocUrl = docHref;
      else if (docHref.startsWith("/")) bidDocUrl = GEM_BASE + docHref;
      else bidDocUrl = GEM_BASE + "/" + docHref;
    }

    bids.push({
      bidNo: bidNoText,
      raNo,
      items,
      quantity,
      department,
      address,
      startDate,
      endDate,
      bidDocUrl,
      raDocUrl,
      corrigendumUrl: null,
    });
  });

  return bids;
}

// ── Download a file ─────────────────────────────────────────────────────────
async function downloadFile(
  page: Page,
  url: string,
  destPath: string
): Promise<boolean> {
  try {
    log(`  Downloading: ${url}`);
    const response = await page.evaluate(async (downloadUrl: string) => {
      const resp = await fetch(downloadUrl, { credentials: "include" });
      if (!resp.ok) return null;
      const buffer = await resp.arrayBuffer();
      return Array.from(new Uint8Array(buffer));
    }, url);

    if (!response) {
      log(`  ⚠ Failed to download: ${url}`);
      return false;
    }

    fs.writeFileSync(destPath, Buffer.from(response));
    log(`  ✓ Saved: ${path.basename(destPath)}`);
    return true;
  } catch (err) {
    log(`  ✗ Error downloading ${url}: ${(err as Error).message}`);
    return false;
  }
}

// ── Download secondary documents (corrigendum/ATC) ──────────────────────────
async function downloadSecondaryDocs(
  page: Page,
  bidNo: string,
  bidDocUrl: string | null
): Promise<string[]> {
  const secondaryFiles: string[] = [];

  if (!bidDocUrl) return secondaryFiles;

  // Extract document ID from the URL
  const docIdMatch = bidDocUrl.match(/showbidDocument\/(\d+)/);
  if (!docIdMatch) return secondaryFiles;
  const docId = docIdMatch[1];

  try {
    // Try fetching corrigendum/other details
    const otherDetailsUrl = `${GEM_BASE}/public-bid-other-details/${docId}`;
    log(`  Checking secondary docs: ${otherDetailsUrl}`);

    const html = await page.evaluate(async (url: string) => {
      try {
        const resp = await fetch(url, {
          method: "POST",
          credentials: "include",
          headers: { "X-Requested-With": "XMLHttpRequest" },
        });
        if (!resp.ok) return null;
        return await resp.text();
      } catch {
        return null;
      }
    }, otherDetailsUrl);

    if (html) {
      const $ = cheerio.load(html);
      const bidDir = path.join(DOWNLOAD_DIR, sanitizeFilename(bidNo));
      ensureDirExists(bidDir);

      // Look for any document download links
      $('a[href*="Document"], a[href*="document"], a[href*="pdf"], a[href*="download"]').each(
        (_, el) => {
          const href = $(el).attr("href");
          if (href) {
            const fullUrl = href.startsWith("http") ? href : GEM_BASE + href;
            const linkText = $(el).text().trim() || `secondary_doc_${_}`;
            const fileName =
              sanitizeFilename(linkText).substring(0, 50) + ".pdf";
            const filePath = path.join(bidDir, fileName);

            // Queue for download - we'll download below
            secondaryFiles.push(fullUrl + "|||" + filePath);
          }
        }
      );

      // Also look for ATC document links
      $('a[href*="showatcDocument"], a[href*="atc"]').each((_, el) => {
        const href = $(el).attr("href");
        if (href) {
          const fullUrl = href.startsWith("http") ? href : GEM_BASE + href;
          const linkText = $(el).text().trim() || `atc_doc_${_}`;
          const fileName = sanitizeFilename(linkText).substring(0, 50) + ".pdf";
          const bidDir2 = path.join(DOWNLOAD_DIR, sanitizeFilename(bidNo));
          ensureDirExists(bidDir2);
          const filePath = path.join(bidDir2, fileName);
          secondaryFiles.push(fullUrl + "|||" + filePath);
        }
      });
    }
  } catch (err) {
    log(
      `  ⚠ Could not fetch secondary docs for ${bidNo}: ${(err as Error).message}`
    );
  }

  // Download all secondary files
  const downloadedPaths: string[] = [];
  for (const entry of secondaryFiles) {
    const [url, filePath] = entry.split("|||");
    const success = await downloadFile(page, url, filePath);
    if (success) downloadedPaths.push(filePath);
    await sleep(500);
  }

  return downloadedPaths;
}

// ── Insert into Supabase ────────────────────────────────────────────────────
async function insertTenderToSupabase(
  bid: ScrapedBid,
  primaryDocPath: string | null,
  secondaryDocPaths: string[]
) {
  const parsedStart = parseGemDate(bid.startDate);
  const parsedEnd = parseGemDate(bid.endDate);

  // Build a description with all the scraped metadata
  const descParts = [
    bid.items ? `Items: ${bid.items}` : "",
    bid.quantity ? `Quantity: ${bid.quantity}` : "",
    bid.department ? `Department: ${bid.department}` : "",
    bid.address ? `Address: ${bid.address}` : "",
    bid.raNo ? `RA No: ${bid.raNo}` : "",
    `Source: GeM (Government e-Marketplace)`,
    bid.bidDocUrl ? `Bid Document: ${bid.bidDocUrl}` : "",
    primaryDocPath ? `Downloaded PDF: ${primaryDocPath}` : "",
    secondaryDocPaths.length > 0
      ? `Secondary Docs: ${secondaryDocPaths.join(", ")}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");

  const tenderData = {
    title: bid.items || `GeM Bid ${bid.bidNo}`,
    reference_no: bid.bidNo,
    description: descParts,
    authority_name: bid.department,
    authority_type: "Government",
    published_date: parsedStart,
    bid_end_date: parsedEnd,
    status: "active",
  };

  // Check if tender already exists
  const { data: existing } = await supabase
    .from("tenders")
    .select("id")
    .eq("reference_no", bid.bidNo)
    .maybeSingle();

  let tenderId = existing?.id;

  if (existing) {
    log(`  ↻ Updating existing tender: ${bid.bidNo}`);
    const { error } = await supabase
      .from("tenders")
      .update(tenderData)
      .eq("reference_no", bid.bidNo);
    if (error) log(`  ✗ Update error: ${error.message}`);
    else log(`  ✓ Updated: ${bid.bidNo}`);
  } else {
    log(`  + Inserting new tender: ${bid.bidNo}`);
    const { data, error } = await supabase.from("tenders").insert(tenderData).select("id").single();
    if (error) log(`  ✗ Insert error: ${error.message}`);
    else {
      log(`  ✓ Inserted: ${bid.bidNo}`);
      if (data) tenderId = data.id;
    }
  }

  if (!tenderId) return;

  const uploadAndInsertDoc = async (filePath: string) => {
    try {
      if (!fs.existsSync(filePath)) return;
      
      const fileName = path.basename(filePath);
      const fileExt = path.extname(fileName).slice(1) || "pdf";
      const fileBuffer = fs.readFileSync(filePath);
      const stat = fs.statSync(filePath);
      
      const { data: existDoc } = await supabase.from('tender_documents')
        .select('id').eq('tender_id', tenderId).eq('file_name', fileName).maybeSingle();
        
      if (existDoc) {
        log(`  ↻ Doc already linked: ${fileName}`);
        return;
      }

      const storagePath = `${tenderId}/${Date.now()}_${fileName}`;
      
      const { error: uploadError } = await supabase.storage
        .from('tender-docs')
        .upload(storagePath, fileBuffer, {
          contentType: fileExt === 'pdf' ? 'application/pdf' : 'application/octet-stream',
          upsert: true
        });
        
      if (uploadError) {
        log(`  ✗ Failed to upload doc: ${uploadError.message}`);
        return;
      }
      
      const { data: { publicUrl } } = supabase.storage.from('tender-docs').getPublicUrl(storagePath);
      
      const { error: insertDocError } = await supabase.from('tender_documents').insert({
        tender_id: tenderId,
        file_name: fileName,
        public_url: publicUrl,
        file_type: fileExt,
        file_size: stat.size
      });

      if (insertDocError) log(`  ✗ Failed to insert doc record: ${insertDocError.message}`);
      else log(`  ✓ Uploaded and linked doc: ${fileName}`);
      
    } catch (err) {
      log(`  ✗ Error handling doc ${filePath}: ${(err as Error).message}`);
    }
  };

  if (primaryDocPath) await uploadAndInsertDoc(primaryDocPath);
  for (const docPath of secondaryDocPaths) await uploadAndInsertDoc(docPath);
}

// ── Main Scraper ────────────────────────────────────────────────────────────
async function main() {
  console.log("═".repeat(60));
  console.log("  GeM Bidplus Scraper — CCTV Tenders");
  console.log("═".repeat(60));
  log(`Keyword: "${KEYWORD}"`);
  log(`Download directory: ${DOWNLOAD_DIR}`);

  ensureDirExists(DOWNLOAD_DIR);

  // Launch browser
  log("Launching browser...");
  const browser: Browser = await puppeteer.launch({
    headless: true,
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
    ],
  });

  const page: Page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 768 });
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  );

  try {
    // Navigate to bid listing page
    log("Navigating to GeM Bidplus...");
    await page.goto(ALL_BIDS_URL, { waitUntil: "networkidle2", timeout: 60000 });
    await sleep(2000);

    // Enter search keyword
    log(`Searching for "${KEYWORD}"...`);
    await page.waitForSelector("#searchBid", { timeout: 10000 });
    await page.type("#searchBid", KEYWORD);
    await sleep(500);

    // Click search button
    await page.click("#searchBidRA");
    await sleep(3000);

    // Get total page count
    const totalRecordsText = await page.evaluate(() => {
      const el = document.querySelector("#pagi_content")?.previousElementSibling;
      return el?.textContent || "";
    });
    log(`Results: ${totalRecordsText.trim()}`);

    // Parse total pages from pagination
    const totalPages = await page.evaluate(() => {
      const paginationLinks = document.querySelectorAll(".pagination a, .pagination li a");
      let maxPage = 1;
      paginationLinks.forEach((link) => {
        const text = link.textContent?.trim();
        const num = parseInt(text || "0");
        if (!isNaN(num) && num > maxPage) maxPage = num;
      });
      return maxPage;
    });

    const pagesToScrape = Math.min(totalPages, MAX_PAGES);
    log(`Total pages found: ${totalPages}, scraping up to: ${pagesToScrape}`);

    let allBids: ScrapedBid[] = [];

    // Scrape page by page
    for (let pageNum = 1; pageNum <= pagesToScrape; pageNum++) {
      log(`\n── Page ${pageNum}/${pagesToScrape} ──`);

      // Get the page HTML
      const pageHtml = await page.evaluate(() => {
        const content = document.querySelector("#pagi_content");
        return content?.innerHTML || document.body.innerHTML;
      });

      const bids = parseBidsFromHtml(pageHtml);
      log(`Found ${bids.length} bids on page ${pageNum}`);
      allBids = allBids.concat(bids);

      // Navigate to next page if not the last
      if (pageNum < pagesToScrape) {
        const hasNextPage = await page.evaluate((nextPage: number) => {
          const links = document.querySelectorAll(
            ".pagination a, .pagination li a"
          );
          for (const link of links) {
            const text = link.textContent?.trim();
            if (text === "Next" || text === String(nextPage)) {
              (link as HTMLElement).click();
              return true;
            }
          }
          return false;
        }, pageNum + 1);

        if (!hasNextPage) {
          log("No more pages available.");
          break;
        }
        await sleep(3000);
      }
    }

    log(`\n${"═".repeat(60)}`);
    log(`Total bids scraped: ${allBids.length}`);
    log(`${"═".repeat(60)}`);

    // Download documents and insert into Supabase
    for (let i = 0; i < allBids.length; i++) {
      const bid = allBids[i];
      log(`\n[${i + 1}/${allBids.length}] Processing: ${bid.bidNo}`);
      log(`  Items: ${bid.items}`);
      log(`  Department: ${bid.department}`);
      log(`  End Date: ${bid.endDate}`);

      // Create bid-specific folder
      const bidDir = path.join(DOWNLOAD_DIR, sanitizeFilename(bid.bidNo));
      ensureDirExists(bidDir);

      // Download primary bid document
      let primaryDocPath: string | null = null;
      if (bid.bidDocUrl) {
        const fileName = `${sanitizeFilename(bid.bidNo)}_bid_document.pdf`;
        const filePath = path.join(bidDir, fileName);
        const success = await downloadFile(page, bid.bidDocUrl, filePath);
        if (success) primaryDocPath = filePath;
        await sleep(1000);
      }

      // Download RA document
      if (bid.raDocUrl) {
        const fileName = `${sanitizeFilename(bid.bidNo)}_ra_document.pdf`;
        const filePath = path.join(bidDir, fileName);
        await downloadFile(page, bid.raDocUrl, filePath);
        await sleep(1000);
      }

      // Download secondary documents (corrigendum, ATC, etc.)
      const secondaryPaths = await downloadSecondaryDocs(
        page,
        bid.bidNo,
        bid.bidDocUrl
      );

      // Insert into Supabase
      await insertTenderToSupabase(bid, primaryDocPath, secondaryPaths);

      // Rate limiting
      await sleep(500);
    }

    log(`\n${"═".repeat(60)}`);
    log("✓ Scraping complete!");
    log(`Total bids processed: ${allBids.length}`);
    log(`Documents saved to: ${DOWNLOAD_DIR}`);
    log(`${"═".repeat(60)}`);
  } catch (error) {
    log(`✗ Fatal error: ${(error as Error).message}`);
    console.error(error);
  } finally {
    await browser.close();
    log("Browser closed.");
  }
}

// Run
main().catch(console.error);

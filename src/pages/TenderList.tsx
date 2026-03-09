import { useEffect, useState } from "react";
import { supabase } from "../supabaseClient";
import { useNavigate } from "react-router-dom";

interface Tender {
  id: string;
  title: string;
  reference_no: string;
  authority_name: string;
  bid_end_date: string;
  status: string;
}

const styles = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=DM+Sans:ital,opsz,wght@0,9..40,300;0,9..40,400;0,9..40,500;0,9..40,600;1,9..40,300&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .tl-root {
    font-family: 'DM Sans', sans-serif;
    min-height: 100vh;
    background: #f5f7fa;
    color: #1e293b;
    padding: 48px 24px 80px;
  }

  .tl-container {
    max-width: 1100px;
    margin: 0 auto;
  }

  /* Header */
  .tl-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    margin-bottom: 32px;
    border-bottom: 1px solid #e2e8f0;
    padding-bottom: 28px;
    gap: 16px;
    flex-wrap: wrap;
  }

  .tl-header-left {}

  .tl-badge {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    background: rgba(2, 132, 199, 0.08);
    border: 1px solid rgba(2, 132, 199, 0.2);
    color: #0284c7;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    padding: 5px 12px;
    border-radius: 4px;
    margin-bottom: 12px;
  }

  .tl-title {
    font-family: 'DM Serif Display', serif;
    font-size: 34px;
    color: #0f172a;
    line-height: 1.1;
    margin-bottom: 6px;
  }

  .tl-subtitle {
    color: #94a3b8;
    font-size: 14px;
    font-weight: 300;
  }

  .tl-count {
    background: #f1f5f9;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    padding: 8px 16px;
    font-size: 13px;
    color: #64748b;
    font-weight: 500;
    white-space: nowrap;
    align-self: flex-end;
  }

  .tl-count span {
    color: #0284c7;
    font-weight: 700;
    font-size: 18px;
    display: block;
    line-height: 1.1;
  }

  /* Search / Filter bar */
  .tl-toolbar {
    display: flex;
    align-items: center;
    gap: 12px;
    margin-bottom: 20px;
    flex-wrap: wrap;
  }

  .tl-search-wrap {
    position: relative;
    flex: 1;
    min-width: 200px;
  }

  .tl-search-icon {
    position: absolute;
    left: 12px;
    top: 50%;
    transform: translateY(-50%);
    color: #94a3b8;
    pointer-events: none;
  }

  .tl-search {
    width: 100%;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    color: #1e293b;
    font-family: 'DM Sans', sans-serif;
    font-size: 14px;
    padding: 9px 14px 9px 38px;
    outline: none;
    transition: border-color 0.15s, box-shadow 0.15s;
  }

  .tl-search::placeholder { color: #cbd5e1; }
  .tl-search:focus {
    border-color: #0284c7;
    box-shadow: 0 0 0 3px rgba(2,132,199,0.08);
  }

  .tl-filter-select {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 6px;
    color: #64748b;
    font-family: 'DM Sans', sans-serif;
    font-size: 13px;
    font-weight: 500;
    padding: 9px 14px;
    outline: none;
    cursor: pointer;
    transition: border-color 0.15s;
  }

  .tl-filter-select:focus { border-color: #0284c7; }

  /* Table card */
  .tl-card {
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
    box-shadow: 0 1px 4px rgba(0,0,0,0.04);
  }

  .tl-table {
    width: 100%;
    border-collapse: collapse;
  }

  .tl-table thead tr {
    background: #f8fafc;
    border-bottom: 1px solid #e2e8f0;
  }

  .tl-table th {
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #94a3b8;
    padding: 13px 18px;
    text-align: left;
    white-space: nowrap;
  }

  .tl-table tbody tr {
    border-bottom: 1px solid #f1f5f9;
    cursor: pointer;
    transition: background 0.12s;
  }

  .tl-table tbody tr:last-child { border-bottom: none; }

  .tl-table tbody tr:hover { background: #f0f9ff; }

  .tl-table td {
    padding: 15px 18px;
    font-size: 14px;
    color: #374151;
    vertical-align: middle;
  }

  .tl-title-cell {
    font-weight: 500;
    color: #0f172a !important;
    max-width: 280px;
  }

  .tl-title-text {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    display: block;
  }

  .tl-ref {
    font-family: 'DM Mono', 'Courier New', monospace;
    font-size: 12px !important;
    color: #64748b !important;
    background: #f1f5f9;
    border-radius: 4px;
    padding: 3px 7px;
    display: inline-block;
  }

  .tl-date {
    color: #64748b !important;
    font-size: 13px !important;
  }

  .tl-date-overdue { color: #ef4444 !important; font-weight: 500; }

  .tl-chevron {
    color: #cbd5e1;
    transition: color 0.12s, transform 0.12s;
    display: flex;
    align-items: center;
  }

  .tl-table tbody tr:hover .tl-chevron {
    color: #0284c7;
    transform: translateX(2px);
  }

  /* Status badges */
  .tl-status {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11px;
    font-weight: 600;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 4px 9px;
    border-radius: 999px;
    white-space: nowrap;
  }

  .tl-status::before {
    content: '';
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: currentColor;
  }

  .tl-status-active    { background: #dcfce7; color: #16a34a; }
  .tl-status-closed    { background: #fee2e2; color: #dc2626; }
  .tl-status-draft     { background: #f1f5f9; color: #64748b; }
  .tl-status-pending   { background: #fef9c3; color: #ca8a04; }
  .tl-status-cancelled { background: #fde8d8; color: #ea580c; }
  .tl-status-default   { background: #f1f5f9; color: #64748b; }

  /* Empty state */
  .tl-empty {
    padding: 72px 24px;
    text-align: center;
    color: #94a3b8;
  }

  .tl-empty-icon {
    width: 48px;
    height: 48px;
    background: #f1f5f9;
    border-radius: 12px;
    margin: 0 auto 16px;
    display: flex;
    align-items: center;
    justify-content: center;
  }

  .tl-empty-title {
    font-size: 15px;
    font-weight: 600;
    color: #64748b;
    margin-bottom: 4px;
  }

  .tl-empty-sub {
    font-size: 13px;
    color: #94a3b8;
  }

  /* Loading skeleton */
  .tl-skeleton-row td {
    padding: 18px 18px;
  }

  .tl-skeleton-bar {
    height: 12px;
    background: linear-gradient(90deg, #f1f5f9 25%, #e2e8f0 50%, #f1f5f9 75%);
    background-size: 200% 100%;
    border-radius: 6px;
    animation: shimmer 1.4s infinite;
  }

  @keyframes shimmer {
    0% { background-position: 200% 0; }
    100% { background-position: -200% 0; }
  }

  /* Footer */
  .tl-footer {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 14px 18px;
    border-top: 1px solid #f1f5f9;
    background: #f8fafc;
    font-size: 12px;
    color: #94a3b8;
  }

  @media (max-width: 640px) {
    .tl-title { font-size: 26px; }
    .tl-table th:nth-child(3),
    .tl-table td:nth-child(3) { display: none; }
    .tl-table th:last-child,
    .tl-table td:last-child { display: none; }
  }
`;

const statusClass = (status: string) => {
  const s = status?.toLowerCase();
  if (s === "active" || s === "open") return "tl-status tl-status-active";
  if (s === "closed") return "tl-status tl-status-closed";
  if (s === "draft") return "tl-status tl-status-draft";
  if (s === "pending") return "tl-status tl-status-pending";
  if (s === "cancelled") return "tl-status tl-status-cancelled";
  return "tl-status tl-status-default";
};

const formatDate = (dateStr: string) => {
  if (!dateStr) return { label: "—", overdue: false };
  const date = new Date(dateStr);
  const now = new Date();
  const overdue = date < now;
  return { label: date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }), overdue };
};

const TenderList = () => {
  const [tenders, setTenders] = useState<Tender[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [scraping, setScraping] = useState(false);
  const [scrapeProgress, setScrapeProgress] = useState("");
  const [scrapeError, setScrapeError] = useState("");
  const [scrapeKeyword, setScrapeKeyword] = useState("cctv");
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const navigate = useNavigate();

  useEffect(() => {
    fetchTenders();
  }, []);

  const fetchTenders = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("tenders")
      .select("id, title, reference_no, authority_name, bid_end_date, status")
      .order("created_at", { ascending: false });

    if (error) console.error(error);
    else setTenders(data || []);
    setLoading(false);
  };

  const handleScrape = async () => {
    if (!scrapeKeyword.trim()) return;
    setScraping(true);
    setScrapeProgress("Initializing scraper...");
    setScrapeError("");
    setLogs([]);
    setShowLogs(true);
    
    try {
      const response = await fetch("/api/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ keyword: scrapeKeyword })
      });
      
      if (!response.ok) {
        const err = await response.json();
        throw new Error(err.error || "Failed to start scraping");
      }
      
      const reader = response.body?.getReader();
      const decoder = new TextDecoder("utf-8");
      
      if (!reader) throw new Error("No readable stream");
      
      let chunkBuffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        
        chunkBuffer += decoder.decode(value, { stream: true });
        const lines = chunkBuffer.split('\\n');
        
        // Keep the last incomplete line in the buffer
        chunkBuffer = lines.pop() || "";
        
        lines.forEach(line => {
          if (line.startsWith("data: ")) {
            try {
              const data = JSON.parse(line.slice(6));
              if (data.log) {
                setScrapeProgress(data.log);
                setLogs(prev => [...prev, data.log]);
              }
              if (data.error) {
                setScrapeError(data.error);
                setLogs(prev => [...prev, "ERROR: " + data.error]);
              }
              if (data.done) {
                setScrapeProgress("Done ✓");
                setScraping(false);
                fetchTenders(); // Refresh list
              }
            } catch (e) {
              // ignore parse error
            }
          }
        });
      }
    } catch (err) {
      setScrapeError((err as Error).message);
      setScraping(false);
    }
  };

  const filtered = tenders.filter((t) => {
    const matchSearch =
      t.title?.toLowerCase().includes(search.toLowerCase()) ||
      t.reference_no?.toLowerCase().includes(search.toLowerCase()) ||
      t.authority_name?.toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === "all" || t.status?.toLowerCase() === statusFilter;
    return matchSearch && matchStatus;
  });

  const uniqueStatuses = Array.from(new Set(tenders.map((t) => t.status).filter(Boolean)));

  return (
    <>
      <style>{styles}</style>
      <div className="tl-root">
        <div className="tl-container">

          {/* Header */}
          <div className="tl-header">
            <div className="tl-header-left">
              <div className="tl-badge">Procurement</div>
              <h1 className="tl-title">Tender List</h1>
              <p className="tl-subtitle">Browse and manage all published tender listings.</p>
            </div>
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: "10px" }}>
              <div className="tl-count">
                <span>{filtered.length}</span>
                {filtered.length === tenders.length ? "Total tenders" : `of ${tenders.length} tenders`}
              </div>
              
              <div style={{ display: "flex", gap: "8px", alignItems: "center", background: "#fff", padding: "6px", borderRadius: "8px", border: "1px solid #e2e8f0" }}>
                <input 
                  type="text" 
                  value={scrapeKeyword}
                  onChange={e => setScrapeKeyword(e.target.value)}
                  placeholder="Keyword (e.g. cctv)" 
                  style={{ border: "none", outline: "none", background: "#f1f5f9", padding: "8px 12px", borderRadius: "6px", fontSize: "13px", width: "140px", fontFamily: "inherit" }}
                  disabled={scraping}
                />
                <button
                  onClick={handleScrape}
                  disabled={scraping || !scrapeKeyword.trim()}
                  style={{
                    display: "inline-flex", alignItems: "center", gap: "6px",
                    background: scraping ? "#cbd5e1" : "linear-gradient(135deg, #7c3aed, #0284c7)",
                    color: "#fff", border: "none", padding: "8px 16px", borderRadius: "6px",
                    fontSize: "13px", fontWeight: 600, cursor: scraping ? "not-allowed" : "pointer", fontFamily: "inherit"
                  }}
                >
                  {scraping ? (
                    <><span style={{ width: 12, height: 12, border: "2px solid rgba(255,255,255,0.3)", borderTopColor: "#fff", borderRadius: "50%", display: "inline-block", animation: "spin 0.6s linear infinite" }} /> Scraping...</>
                  ) : "Run Scraper"}
                </button>
              </div>
            </div>
          </div>

          {/* Scraper Logs Panel */}
          {showLogs && (
            <div style={{ marginBottom: 20, background: "#0f172a", borderRadius: 8, overflow: "hidden" }}>
              <div style={{ padding: "10px 16px", background: "#1e293b", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <span style={{ color: "#fff", fontSize: 13, fontWeight: 600 }}>Scraper Progress: {scrapeProgress}</span>
                <div style={{ display: "flex", gap: 10 }}>
                  {scrapeError && <span style={{ color: "#f87171", fontSize: 13 }}>{scrapeError}</span>}
                  <button onClick={() => setShowLogs(false)} style={{ background: "none", border: "none", color: "#94a3b8", cursor: "pointer", fontSize: 16 }}>×</button>
                </div>
              </div>
              <div style={{ padding: "16px", maxHeight: "250px", overflowY: "auto", fontFamily: "monospace", fontSize: 12, color: "#a5b4fc", lineHeight: 1.5 }}>
                {logs.length === 0 && <span style={{ color: "#64748b" }}>Waiting for scraper to start...</span>}
                {logs.map((log, i) => <div key={i} style={{ color: log.includes("ERROR") || log.includes("✗") ? "#fca5a5" : log.includes("✓") || log.includes("+") ? "#86efac" : "inherit" }}>{log}</div>)}
              </div>
            </div>
          )}

          {/* Toolbar */}
          <div className="tl-toolbar">
            <div className="tl-search-wrap">
              <svg className="tl-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/>
              </svg>
              <input
                className="tl-search"
                placeholder="Search by title, reference, or authority…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className="tl-filter-select"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">All Statuses</option>
              {uniqueStatuses.map((s) => (
                <option key={s} value={s.toLowerCase()}>{s}</option>
              ))}
            </select>
          </div>

          {/* Table */}
          <div className="tl-card">
            <table className="tl-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Reference</th>
                  <th>Authority</th>
                  <th>Bid End Date</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }).map((_, i) => (
                    <tr key={i} className="tl-skeleton-row">
                      <td><div className="tl-skeleton-bar" style={{ width: "70%" }} /></td>
                      <td><div className="tl-skeleton-bar" style={{ width: "55%" }} /></td>
                      <td><div className="tl-skeleton-bar" style={{ width: "60%" }} /></td>
                      <td><div className="tl-skeleton-bar" style={{ width: "45%" }} /></td>
                      <td><div className="tl-skeleton-bar" style={{ width: "40%" }} /></td>
                      <td></td>
                    </tr>
                  ))
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      <div className="tl-empty">
                        <div className="tl-empty-icon">
                          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/>
                          </svg>
                        </div>
                        <div className="tl-empty-title">No tenders found</div>
                        <div className="tl-empty-sub">Try adjusting your search or filter criteria.</div>
                      </div>
                    </td>
                  </tr>
                ) : (
                  filtered.map((tender) => {
                    const date = formatDate(tender.bid_end_date);
                    return (
                      <tr key={tender.id} onClick={() => navigate(`/tenders/${tender.id}`)}>
                        <td className="tl-title-cell">
                          <span className="tl-title-text">{tender.title}</span>
                        </td>
                        <td>
                          <span className="tl-ref">{tender.reference_no || "—"}</span>
                        </td>
                        <td>{tender.authority_name || "—"}</td>
                        <td>
                          <span className={`tl-date ${date.overdue ? "tl-date-overdue" : ""}`}>
                            {date.label}
                          </span>
                        </td>
                        <td>
                          <span className={statusClass(tender.status)}>
                            {tender.status || "Unknown"}
                          </span>
                        </td>
                        <td>
                          <span className="tl-chevron">
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="9 18 15 12 9 6"/>
                            </svg>
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
            {!loading && filtered.length > 0 && (
              <div className="tl-footer">
                <span>Showing {filtered.length} record{filtered.length !== 1 ? "s" : ""}</span>
                <span>Click a row to view details</span>
              </div>
            )}
          </div>

        </div>
      </div>
    </>
  );
};

export default TenderList;
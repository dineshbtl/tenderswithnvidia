import { buildDateMeta, getFileExt } from "./tenderDetailsHelpers";
import type { Document, SummaryState } from "./tenderDetailsTypes";

const isViewable = (ext: string) =>
  ["pdf", "png", "jpg", "jpeg", "gif", "webp", "svg", "bmp", "doc", "docx"].includes(ext);

const isImage = (ext: string) => ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"].includes(ext);

export function InlinePreview({ doc }: { doc: Document }) {
  const ext = getFileExt(doc.file_name);
  const viewable = isViewable(ext);
  const image = isImage(ext);

  return (
    <div className="td-doc-preview-panel">
      {!viewable ? (
        <div className="td-doc-preview-unsupported">
          <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="#94a3b8" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
          <p>
            Preview not available for{" "}
            <strong style={{ color: "#e2e8f0" }}>.{ext.toUpperCase() || "this file type"}</strong>. Please download to view.
          </p>
        </div>
      ) : image ? (
        <img src={doc.public_url} alt={doc.file_name} className="td-doc-preview-img" />
      ) : ext === "doc" || ext === "docx" ? (
        <iframe
          src={`https://view.officeapps.live.com/op/embed.aspx?src=${encodeURIComponent(doc.public_url)}`}
          className="td-doc-preview-iframe"
          title={doc.file_name}
        />
      ) : (
        <iframe src={doc.public_url} className="td-doc-preview-iframe" title={doc.file_name} />
      )}
    </div>
  );
}

const CLIPBOARD_ICON = "M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 0 2-2h2a2 2 0 0 0 2 2";
const CALENDAR_ICON = "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2z";
const MONEY_ICON = "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z";
const SHIELD_ICON = "M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0 1 12 2.944a11.955 11.955 0 0 1-8.618 3.04A12.02 12.02 0 0 0 3 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z";
const CHECK_ICON = "M9 12l2 2 4-4m6 2a9 9 0 1 1-18 0 9 9 0 0 1 18 0z";
const GEAR_ICON = "M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 0 0 2.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 0 0 1.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 0 0-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 0 0-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 0 0-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 0 0-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 0 0 1.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z";
const FACTORY_ICON = "M3 21h18M3 7v14M9 3v18M13 7l8-4v18M9 7h4M9 11h4M9 15h4";
const LIGHTBULB_ICON = "M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z";

function getSectionIcon(title: string): string | undefined {
  const t = title.toLowerCase();
  if (t.includes("synopsis")) return CLIPBOARD_ICON;
  if (t.includes("key date") || t.includes("timeline") || t.includes("schedule")) return CALENDAR_ICON;
  if (t.includes("scope")) return CLIPBOARD_ICON;
  if (t.includes("specification") || t.includes("equipment")) return GEAR_ICON;
  if (t.includes("oem") || t.includes("manufacturer")) return FACTORY_ICON;
  if (t.includes("financial") && t.includes("eligibility")) return MONEY_ICON;
  if (t.includes("eligibility") && t.includes("technical")) return CHECK_ICON;
  if (t.includes("eligibility") || t.includes("bidder")) return SHIELD_ICON;
  if (t.includes("financial") || t.includes("fee")) return MONEY_ICON;
  if (t.includes("strategic") || t.includes("observation")) return LIGHTBULB_ICON;
  return undefined;
}

function isSynopsisSection(title: string): boolean {
  return /synopsis/i.test(title);
}

function isDateSection(title: string): boolean {
  return /key\s*date|timeline|schedule/i.test(title);
}

function isStructuredSection(title: string): boolean {
  const t = title.toLowerCase();
  return t.includes("eligibility") || t.includes("bidder") || t.includes("oem") ||
    t.includes("manufacturer") || t.includes("financial") || t.includes("fee") ||
    t.includes("synopsis");
}

function isFullWidthSection(title: string): boolean {
  const t = title.toLowerCase();
  return t.includes("synopsis") || t.includes("scope") || t.includes("strategic") ||
    t.includes("specification") || t.includes("equipment");
}

export function SummaryPanel({ state, onRegenerate }: { state: SummaryState; onRegenerate?: () => void }) {
  if (state.status === "loading") {
    return (
      <div className="td-summary-panel">
        <div className="td-summary-loading">
          <div className="td-summary-spinner" />
          Extracting and summarizing document… this may take a few seconds.
        </div>
      </div>
    );
  }

  if (state.status === "error") {
    return (
      <div className="td-summary-panel">
        <div className="td-summary-error">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="8" x2="12" y2="12" />
            <line x1="12" y1="16" x2="12.01" y2="16" />
          </svg>
          {state.message}
        </div>
      </div>
    );
  }

  if (state.status === "done") {
    return (
      <div className="td-summary-panel">
        <div className="td-summary-header">
          <div className="td-summary-badge">
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2a10 10 0 1 0 10 10H12V2z" />
              <path d="M12 2a10 10 0 0 1 10 10" />
            </svg>
            AI Summary
          </div>
          <span className="td-summary-title">Document Summary</span>
          {state.cached && (
            <span
              style={{
                fontSize: 10,
                color: "#22c55e",
                background: "rgba(34,197,94,0.08)",
                border: "1px solid rgba(34,197,94,0.2)",
                borderRadius: 999,
                padding: "2px 8px",
                fontWeight: 600,
                letterSpacing: "0.06em",
                marginLeft: 4,
              }}
            >
              ✓ Cached
            </span>
          )}
          <span className="td-summary-model" style={{ marginLeft: "auto" }} />
          {state.cached && onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              style={{
                fontSize: 11,
                color: "#64748b",
                background: "none",
                border: "1px solid #e2e8f0",
                borderRadius: 6,
                padding: "3px 10px",
                cursor: "pointer",
                fontFamily: "inherit",
                marginLeft: 6,
              }}
              title="Re-generate summary from the document"
            >
              ↻ Re-generate
            </button>
          )}
        </div>
        <div className="td-summary-grid">
          {state.sections.map((sec) => {
            const iconPath = getSectionIcon(sec.title);
            const isSynopsis = isSynopsisSection(sec.title);
            const isDates = isDateSection(sec.title);
            const isStructured = isStructuredSection(sec.title);
            const isFullWidth = isFullWidthSection(sec.title);

            const renderContent = () => {
              if (isSynopsis || isStructured) {
                const lines = sec.content.split("\n").map((l) => l.trim()).filter(Boolean);
                const items: { key: string; val: string; isBullet: boolean }[] = [];
                for (const line of lines) {
                  if (/^[-•*]\s/.test(line)) {
                    items.push({ key: "", val: line.replace(/^[-•*]\s*/, ""), isBullet: true });
                  } else if (line.includes(":")) {
                    const parts = line.split(":");
                    items.push({ key: parts[0].trim(), val: parts.slice(1).join(":").trim(), isBullet: false });
                  } else {
                    items.push({ key: "", val: line, isBullet: false });
                  }
                }
                return (
                  <div className="it-synopsis-grid" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    {items.map((it, i) => (
                      it.isBullet ? (
                        <div key={i} style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: "6px 10px", borderRadius: 6, background: "rgba(2,132,199,0.04)", border: "1px solid rgba(2,132,199,0.12)" }}>
                          <span style={{ color: "#0284c7", fontWeight: 700, flexShrink: 0, marginTop: 1 }}>•</span>
                          <span style={{ fontSize: 13, color: "#1e293b", lineHeight: 1.5 }}>{it.val}</span>
                        </div>
                      ) : it.key ? (
                        <div key={i} className="it-synopsis-item" style={it.key.includes("NAME") || it.key.includes("TENDER") ? { gridColumn: "1 / -1" } : {}}>
                          <div className="it-synopsis-key">{it.key}</div>
                          <div className={`it-synopsis-val ${it.key.includes("VALUE") || it.key.includes("EMD") || it.key.includes("TURNOVER") || it.key.includes("FEE") ? "highlight" : ""}`}>{it.val}</div>
                        </div>
                      ) : (
                        <div key={i} style={{ fontSize: 13, color: "#334155", padding: "4px 0", lineHeight: 1.5 }}>{it.val}</div>
                      )
                    ))}
                  </div>
                );
              }
              if (isDates) {
                const dateRows = sec.content
                  .split("\n")
                  .filter((l) => l.trim())
                  .map((l) => {
                    const parts = l.includes("—") ? l.split("—") : l.split(":");
                    return { event: parts[0].trim(), date: parts.slice(1).join(" ").trim() };
                  });
                const now = new Date();
                const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
                const dates = dateRows
                  .map((row) => buildDateMeta(row.event, row.date, today))
                  .sort((a, b) => {
                    if (a.diffDays === null && b.diffDays === null) return 0;
                    if (a.diffDays === null) return 1;
                    if (b.diffDays === null) return -1;
                    const aPast = a.diffDays < 0;
                    const bPast = b.diffDays < 0;
                    if (aPast !== bPast) return aPast ? 1 : -1;
                    return aPast ? b.diffDays - a.diffDays : a.diffDays - b.diffDays;
                  });
                const nextDeadline = dates.find((d) => d.diffDays !== null && d.diffDays >= 0) ?? null;

                return (
                  <div>
                    {nextDeadline && (
                      <div className="it-date-next">
                        <span className="it-date-next-label">Next deadline</span>
                        <span className="it-date-next-event">{nextDeadline.event}</span>
                        <span className="it-date-next-value">{nextDeadline.date}</span>
                        <span className="it-date-next-badge">
                          {nextDeadline.diffDays === 0
                            ? "Today"
                            : `${nextDeadline.diffDays} day${nextDeadline.diffDays > 1 ? "s" : ""} left`}
                        </span>
                      </div>
                    )}
                    {dates.map((d, i) => (
                      <div key={i} className="it-date-row">
                        <div className="it-date-event">{d.event}</div>
                        <div className="it-date-right">
                          <div className="it-date-val">{d.date}</div>
                          {d.diffDays === null ? null : d.diffDays === 0 ? (
                            <span className="it-date-badge today">Today</span>
                          ) : d.diffDays > 0 ? (
                            <span className="it-date-badge upcoming">
                              {d.diffDays} day{d.diffDays > 1 ? "s" : ""} left
                            </span>
                          ) : (
                            <span className="it-date-badge overdue">
                              {Math.abs(d.diffDays)} day{Math.abs(d.diffDays) > 1 ? "s" : ""} overdue
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                );
              }
              // Generic bullet/list handling (•, -, *)
              const hasBullets = /^[-•*]\s/m.test(sec.content) || sec.content.includes("•");
              if (hasBullets) {
                const lines = sec.content.split("\n").map((l) => l.trim()).filter(Boolean);
                return (
                  <div className="it-bullet-list">
                    {lines.map((line, i) => {
                      const cleaned = line.replace(/^[-•*]\s*/, "").trim();
                      if (!cleaned) return null;
                      return (
                        <div key={i} className="it-bullet-item">
                          <span className="it-bullet-dot">·</span>
                          <span>{cleaned}</span>
                        </div>
                      );
                    })}
                  </div>
                );
              }
              return <div className="td-summary-section-body" style={{ whiteSpace: "pre-wrap" }}>{sec.content}</div>;
            };

            return (
              <div key={sec.title} className="td-summary-section" style={isFullWidth ? { gridColumn: "1 / -1" } : {}}>
                <div className="td-summary-section-title">
                  {iconPath && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d={iconPath} />
                    </svg>
                  )}
                  {sec.title}
                </div>
                {renderContent()}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return null;
}

export function TablesPanel({ tables }: { tables: Array<{ caption: string; data: string[][] }> }) {
  if (!tables || tables.length === 0) return null;

  return (
    <div className="td-summary-panel">
      <div className="td-summary-header">
        <div className="td-summary-badge">
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <line x1="3" y1="9" x2="21" y2="9" />
            <line x1="3" y1="15" x2="21" y2="15" />
            <line x1="9" y1="3" x2="9" y2="21" />
            <line x1="15" y1="3" x2="15" y2="21" />
          </svg>
          Extracted Tables
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        {tables.map((table, idx) => (
          <div
            key={idx}
            style={{
              background: "#fff",
              border: "1px solid #e2e8f0",
              borderRadius: 8,
              overflow: "hidden",
            }}
          >
            {table.caption && (
              <div
                style={{
                  padding: "12px 16px",
                  background: "#f8fafc",
                  borderBottom: "1px solid #e2e8f0",
                  fontSize: 13,
                  fontWeight: 600,
                  color: "#334155",
                }}
              >
                {table.caption}
              </div>
            )}
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12 }}>
                <tbody>
                  {table.data.map((row, rowIdx) => (
                    <tr key={rowIdx}>
                      {row.map((cell, cellIdx) => (
                        <td
                          key={cellIdx}
                          style={{
                            padding: "8px 12px",
                            border: "1px solid #e2e8f0",
                            background: rowIdx === 0 ? "#f8fafc" : "#fff",
                            fontWeight: rowIdx === 0 ? 600 : 400,
                            color: "#475569",
                          }}
                        >
                          {cell}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

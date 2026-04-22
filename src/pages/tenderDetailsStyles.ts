/** Shared layout CSS for Tender Details and Import tender pages. */
export const tenderDetailsStyles = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  .td-root {
    font-family: inherit;
    min-height: 100vh;
    background: #f1f5f9;
    color: hsl(var(--foreground));
    padding: 0 0 80px;
  }

  .td-container { max-width: 960px; margin: 0 auto; padding: 0 1.5rem; }

  .td-back {
    display: inline-flex; align-items: center; gap: 8px; font-size: 13px; font-weight: 500;
    color: #64748b; background: none; border: none; cursor: pointer; padding: 12px 0 24px;
    font-family: inherit; transition: color 0.15s;
  }
  .td-back:hover { color: #0369a1; }

  /* Hero — corporate header */
  .td-hero {
    background: linear-gradient(180deg, #0f172a 0%, #1e293b 100%);
    color: #f8fafc;
    padding: 32px 36px 36px;
    margin: 0 -24px 24px;
    border-bottom: 1px solid rgba(255,255,255,0.06);
  }

  .td-hero-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }

  .td-ref {
    font-family: 'IBM Plex Mono', monospace;
    font-size: 11px; letter-spacing: 0.08em; color: #94a3b8;
    background: rgba(255,255,255,0.06); border: 1px solid rgba(255,255,255,0.1);
    padding: 4px 10px; border-radius: 4px; display: inline-block; margin-bottom: 12px;
  }

  .td-title { font-size: 22px; font-weight: 700; line-height: 1.3; color: #f8fafc; margin-bottom: 12px; letter-spacing: -0.02em; }

  .td-meta { display: flex; align-items: center; gap: 20px; flex-wrap: wrap; font-size: 13px; color: #94a3b8; }
  .td-meta-item { display: flex; align-items: center; gap: 6px; }
  .td-meta-item svg { flex-shrink: 0; opacity: 0.8; }

  .td-status {
    display: inline-flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 600;
    letter-spacing: 0.06em; text-transform: uppercase; padding: 6px 12px; border-radius: 4px;
    background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.12);
  }
  .td-status::before { content: ''; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
  .td-status-active    { color: #86efac; }
  .td-status-closed     { color: #fca5a5; }
  .td-status-draft      { color: #94a3b8; }
  .td-status-pending    { color: #fde047; }
  .td-status-cancelled  { color: #fdba74; }
  .td-status-default    { color: #94a3b8; }

  /* KPI strip */
  .td-kpis {
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 1px;
    background: #cbd5e1; border-radius: 6px; overflow: hidden; margin-bottom: 24px;
  }
  @media (max-width: 640px) { .td-kpis { grid-template-columns: repeat(2, 1fr); } }

  .td-kpi { background: #fff; padding: 18px 20px; border: 1px solid #e2e8f0; }
  .td-kpi-label { font-size: 10px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: #64748b; margin-bottom: 6px; }
  .td-kpi-value-sm { font-size: 15px; font-weight: 700; color: #0f172a; }
  .td-kpi-sub { font-size: 11px; color: #94a3b8; margin-top: 2px; }
  .td-kpi-danger .td-kpi-value-sm { color: #dc2626; }

  /* Cards — glass to match dashboard / mock detail */
  .td-card {
    background: #fff;
    border: 1px solid #e2e8f0;
    border-radius: 1rem;
    overflow: hidden;
    margin-bottom: 16px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04);
  }

  .td-card-header {
    display: flex; align-items: center; gap: 12px; padding: 14px 20px;
    border-bottom: 1px solid hsl(var(--border) / 0.45);
    background: hsl(var(--muted) / 0.35);
  }

  .td-card-icon {
    width: 28px; height: 28px; border-radius: 8px; background: hsl(var(--primary));
    display: flex; align-items: center; justify-content: center; flex-shrink: 0;
  }
  .td-card-icon svg { stroke: hsl(var(--primary-foreground)); }

  .td-card-title { font-size: 12px; font-weight: 600; color: hsl(var(--foreground)); letter-spacing: 0.03em; }

  .td-card-body { padding: 20px 24px; }

  .td-prose { font-size: 14px; color: hsl(var(--muted-foreground)); line-height: 1.7; white-space: pre-wrap; }

  .td-info-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px 24px; }
  .td-info-label { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: hsl(var(--muted-foreground)); margin-bottom: 4px; }
  .td-info-value { font-size: 14px; font-weight: 500; color: hsl(var(--foreground)); }

  /* Eligibility verdict — prominent corporate block */
  .td-eligibility-verdict {
    display: grid; grid-template-columns: auto 1fr; gap: 16px; align-items: start;
    padding: 20px 24px; border-radius: 6px; margin-bottom: 16px; border: 1px solid;
  }
  .td-eligibility-verdict.eligible       { background: #f0fdf4; border-color: #bbf7d0; }
  .td-eligibility-verdict.partial       { background: #fffbeb; border-color: #fde68a; }
  .td-eligibility-verdict.not-eligible   { background: #fef2f2; border-color: #fecaca; }
  .td-eligibility-verdict.unknown        { background: #f8fafc; border-color: #e2e8f0; }

  .td-eligibility-badge {
    font-size: 13px; font-weight: 700; padding: 8px 14px; border-radius: 4px;
    white-space: nowrap; text-align: center;
  }
  .td-eligibility-badge.eligible       { background: #16a34a; color: #fff; }
  .td-eligibility-badge.partial        { background: #ca8a04; color: #fff; }
  .td-eligibility-badge.not-eligible   { background: #dc2626; color: #fff; }
  .td-eligibility-badge.unknown        { background: #64748b; color: #fff; }

  .td-eligibility-summary { font-size: 13px; color: #475569; line-height: 1.6; }

  .td-eligibility-criteria { display: flex; flex-direction: column; gap: 8px; }
  .td-criterion-row {
    display: grid; grid-template-columns: 24px 1fr auto; gap: 12px; align-items: start;
    padding: 12px 14px; border-radius: 4px; border: 1px solid #e2e8f0; font-size: 13px;
  }
  .td-criterion-row.pass { background: #f0fdf4; border-color: #bbf7d0; }
  .td-criterion-row.fail { background: #fef2f2; border-color: #fecaca; }

  /* Documents */
  .td-doc-list { display: flex; flex-direction: column; gap: 10px; }
  .td-doc-entry { border: 1px solid #e2e8f0; border-radius: 6px; overflow: hidden; background: #fff; }
  .td-doc-entry:has(.td-doc-preview-panel) { border-color: #94a3b8; }
  .td-doc-item { display: flex; align-items: center; gap: 12px; padding: 12px 16px; background: #f8fafc; }
  .td-doc-icon { width: 36px; height: 36px; border-radius: 4px; background: #e2e8f0; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
  .td-doc-name { flex: 1; font-size: 13px; font-weight: 600; color: #0f172a; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .td-doc-ext { font-family: 'IBM Plex Mono', monospace; font-size: 10px; font-weight: 600; text-transform: uppercase; padding: 2px 6px; border-radius: 4px; background: #e2e8f0; color: #475569; }
  .td-doc-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
  .td-doc-btn {
    display: inline-flex; align-items: center; gap: 5px; font-size: 12px; font-weight: 600; font-family: inherit;
    padding: 6px 12px; border-radius: 4px; border: 1px solid #cbd5e1; background: #fff; color: #475569;
    cursor: pointer; text-decoration: none; transition: all 0.12s; white-space: nowrap;
  }
  .td-doc-btn:hover { background: #f1f5f9; border-color: #94a3b8; color: #0f172a; }
  .td-doc-btn-preview { background: #0f172a; border-color: #0f172a; color: #fff; }
  .td-doc-btn-preview:hover { background: #1e293b; }
  .td-doc-btn-preview.active { background: #0369a1; border-color: #0369a1; }
  .td-doc-btn-summarize { background: #0f172a; border-color: #0f172a; color: #fff; }
  .td-doc-btn-summarize:hover { background: #1e293b; }
  .td-doc-btn-summarize.active { background: #0369a1; border-color: #0369a1; }
  .td-doc-btn-summarize.loading { opacity: 0.7; cursor: wait; pointer-events: none; }

  .td-doc-preview-panel { border-top: 1px solid #e2e8f0; background: #0f172a; }
  .td-doc-preview-iframe { width: 100%; height: 560px; border: none; display: block; }
  .td-doc-preview-img { display: block; max-width: 100%; max-height: 560px; margin: 0 auto; object-fit: contain; padding: 16px; }
  .td-doc-preview-unsupported { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 48px; color: #94a3b8; text-align: center; }
  .td-no-docs { text-align: center; padding: 32px; color: #64748b; font-size: 14px; }

  .td-summary-panel { border-top: 1px solid #e2e8f0; background: linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%); padding: 24px 28px 28px; }
  .td-summary-header { display: flex; align-items: center; gap: 12px; margin-bottom: 20px; flex-wrap: wrap; }
  .td-summary-badge { font-size: 10px; font-weight: 700; letter-spacing: 0.1em; color: #0369a1; background: #e0f2fe; padding: 5px 12px; border-radius: 4px; border: 1px solid #bae6fd; }
  .td-summary-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
  @media (max-width: 700px) { .td-summary-grid { grid-template-columns: 1fr; } }
  .td-summary-section { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; padding: 18px 20px; box-shadow: 0 1px 3px rgba(0,0,0,0.04); }
  .td-summary-section-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: #0369a1; margin-bottom: 14px; padding-bottom: 10px; border-bottom: 1px solid #e2e8f0; display: flex; align-items: center; gap: 8px; }
  .td-summary-section-body { font-size: 14px; color: #334155; line-height: 1.75; white-space: pre-wrap; }
  .it-synopsis-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 10px; }
  .it-synopsis-item {
    padding: 12px 14px;
    background: linear-gradient(180deg, #ffffff 0%, #f8fafc 100%);
    border: 1px solid #e2e8f0;
    border-left: 3px solid #cbd5e1;
    border-radius: 6px;
    display: flex;
    flex-direction: column;
    gap: 6px;
    box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
  }
  .it-synopsis-key { font-size: 10px; font-weight: 700; color: #64748b; text-transform: uppercase; letter-spacing: 0.06em; }
  .it-synopsis-val { font-size: 14px; font-weight: 600; color: #0f172a; line-height: 1.4; }
  .it-synopsis-val.highlight { color: #0369a1; font-size: 15px; font-weight: 700; }
  .it-synopsis-item:has(.it-synopsis-val.highlight) { border-left-color: #0284c7; }
  .it-date-row {
    display: flex;
    justify-content: space-between;
    gap: 14px;
    padding: 10px 12px;
    background: #fff;
    border: 1px solid #e2e8f0;
    border-left: 3px solid #cbd5e1;
    border-radius: 4px;
    margin-bottom: 8px;
    align-items: center;
  }
  .it-date-event { font-size: 12px; font-weight: 600; color: #334155; }
  .it-date-right { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: flex-end; }
  .it-date-val { font-size: 12px; font-weight: 700; color: #0369a1; }
  .it-date-badge {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.02em;
    border-radius: 999px;
    padding: 2px 8px;
    border: 1px solid transparent;
    white-space: nowrap;
  }
  .it-date-badge.today { color: #0f766e; background: #ccfbf1; border-color: #5eead4; }
  .it-date-badge.upcoming { color: #1d4ed8; background: #dbeafe; border-color: #93c5fd; }
  .it-date-badge.overdue { color: #b91c1c; background: #fee2e2; border-color: #fca5a5; }
  .it-date-next {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-bottom: 10px;
    padding: 10px 12px;
    border: 1px solid #bfdbfe;
    border-left: 3px solid #2563eb;
    border-radius: 6px;
    background: linear-gradient(90deg, #eff6ff 0%, #f8fbff 100%);
  }
  .it-date-next-label {
    font-size: 10px;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: #1d4ed8;
    font-weight: 700;
  }
  .it-date-next-event { font-size: 12px; font-weight: 700; color: #0f172a; }
  .it-date-next-value { font-size: 12px; font-weight: 600; color: #1e40af; }
  .it-date-next-badge {
    margin-left: auto;
    font-size: 10px;
    font-weight: 700;
    color: #1e3a8a;
    background: #dbeafe;
    border: 1px solid #93c5fd;
    border-radius: 999px;
    padding: 2px 8px;
  }
  .it-date-row:has(.it-date-badge.upcoming), .it-date-row:has(.it-date-badge.today) { border-left-color: #0284c7; }
  .it-date-row:has(.it-date-badge.overdue) { border-left-color: #dc2626; background: #fefefe; }
  .it-bullet-list { list-style: none; }
  .it-bullet-item { display: flex; gap: 8px; padding: 6px 0; font-size: 13px; color: #475569; line-height: 1.5; }
  .it-bullet-dot { color: #0369a1; font-weight: 700; }

  .td-summary-loading { display: flex; align-items: center; gap: 10px; padding: 12px 0; color: #64748b; font-size: 13px; }
  .td-summary-spinner { width: 16px; height: 16px; border: 2px solid #e2e8f0; border-top-color: #0369a1; border-radius: 50%; animation: td-spin 0.7s linear infinite; flex-shrink: 0; }
  @keyframes td-spin { to { transform: rotate(360deg); } }
  .td-summary-error { display: flex; gap: 10px; padding: 12px 16px; background: #fef2f2; border: 1px solid #fecaca; border-radius: 4px; color: #dc2626; font-size: 13px; }

  .td-loading { display: flex; flex-direction: column; gap: 16px; }
  .td-skel { background: linear-gradient(90deg, #e2e8f0 25%, #cbd5e1 50%, #e2e8f0 75%); background-size: 200% 100%; border-radius: 6px; animation: td-shimmer 1.4s infinite; }
  @keyframes td-shimmer { 0% { background-position: 200% 0; } 100% { background-position: -200% 0; } }

  @media (max-width: 640px) {
    .td-hero { padding: 24px 20px; margin: 0 -24px 20px; }
    .td-title { font-size: 18px; }
    .td-info-grid { grid-template-columns: 1fr; }
    .td-card-body { padding: 16px 20px; }
  }
`;

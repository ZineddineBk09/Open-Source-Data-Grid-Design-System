import { StrictMode, useCallback, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DataGrid } from '@zineddinebk/grid-react';
import type { ColumnDef, EditAction, GridAuditEvent } from '@zineddinebk/grid-core';
import '@zineddinebk/grid-react/styles.css';
import { generateEmployees, employeeColumns, type Employee } from './data';
import './demo.css';

const REPO = 'Open-Source-Data-Grid-Design-System';
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
const DEMO_URL = `${BASE}/`;
const STORYBOOK_URL = `${BASE}/storybook/`;
const GITHUB_URL = `https://github.com/ZineddineBk09/${REPO}`;

const screenshots = [
  { src: `${BASE}/screenshots/grid-light.png`, alt: 'Grid in light mode with sorting', caption: 'Light mode + sort' },
  { src: `${BASE}/screenshots/grid-dark.png`, alt: 'Grid in dark mode with row selection', caption: 'Dark mode + selection' },
  { src: `${BASE}/screenshots/column-filters.png`, alt: 'Per-column filter bar with active filters', caption: 'Column filters' },
  { src: `${BASE}/screenshots/virtual-scroll.png`, alt: 'Virtual scroll with 100k rows', caption: 'Virtual scroll (100k rows)' },
  { src: `${BASE}/screenshots/pinned-column.png`, alt: 'Sticky pinned columns', caption: 'Column pinning' },
  { src: `${BASE}/screenshots/expandable-hierarchy.png`, alt: 'Expandable tree data rows', caption: 'Tree data' },
];

const employees = generateEmployees(5000);

const features = [
  { title: 'Virtual scrolling', desc: '100k+ rows with @tanstack/virtual — scaled coordinates beyond browser height limits.' },
  { title: 'Typed filters & enum inputs', desc: 'Per-column operators (contains, equals, gt/lt, in) with number, date, and select inputs.' },
  { title: 'Batch editing & validation', desc: 'Cell-level validation, dirty indicators, Save/Discard batch commits, and undo/redo.' },
  { title: 'Aggregations & summary footer', desc: 'Group rollups (sum/avg/min/max/count) and a sticky summary footer row.' },
  { title: 'Clipboard TSV & detail panels', desc: 'Shift-arrow range copy/paste with Excel/Sheets and expandable master-detail row panels.' },
  { title: 'Accessibility, RTL & audit trail', desc: 'ARIA grid focus, keyboard column reorder, RTL logical styles, and compliance audit events.' },
];

const demoColumns: ColumnDef<Employee>[] = employeeColumns.map((col) => {
  if (col.id === 'name') {
    return { ...col, aggregate: 'count', aggregateLabel: 'Count' };
  }
  if (col.id === 'salary') {
    return {
      ...col,
      dataType: 'number',
      aggregate: 'avg',
      aggregateLabel: 'Avg',
      valueFormatter: ({ value }) => `$${Number(value).toLocaleString()}`,
      validate: (val) => (Number(val) < 0 ? 'Salary must be non-negative' : null),
    };
  }
  if (col.id === 'status') {
    return { ...col, filterOptions: ['Active', 'Inactive', 'On Leave'] };
  }
  if (col.id === 'startDate') {
    return { ...col, dataType: 'date' };
  }
  return col;
});

function App() {
  const [data, setData] = useState(employees);
  const [dark, setDark] = useState(false);
  const [batchEditMode, setBatchEditMode] = useState(false);
  const [groupByDept, setGroupByDept] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [rtl, setRtl] = useState(false);
  const [lastAudit, setLastAudit] = useState<GridAuditEvent | null>(null);
  const [selection, setSelection] = useState<Record<string, boolean>>({});

  const handleCellEdit = useCallback((rowId: string, columnId: string, value: unknown) => {
    setData((prev) =>
      prev.map((row) => (row.id === rowId ? { ...row, [columnId]: value } : row)),
    );
  }, []);

  const handleBatchCommit = useCallback((edits: EditAction[]) => {
    setData((prev) => {
      const byRow = new Map<string, Record<string, unknown>>();
      for (const e of edits) {
        const current = byRow.get(e.rowId) ?? {};
        current[e.columnId] = e.nextValue;
        byRow.set(e.rowId, current);
      }
      return prev.map((row) => {
        const patch = byRow.get(row.id);
        return patch ? { ...row, ...patch } : row;
      });
    });
  }, []);

  const grouping = useMemo(() => (groupByDept ? ['department'] : []), [groupByDept]);
  const selectedCount = Object.values(selection).filter(Boolean).length;

  return (
    <div className={`demo-page ${dark ? 'demo--dark' : ''}`}>
      <nav className="demo-nav">
        <a href={DEMO_URL} className="demo-nav__brand">
          OSDG Grid
        </a>
        <div className="demo-nav__links">
          <a href={STORYBOOK_URL}>Storybook</a>
          <a href={`${GITHUB_URL}#readme`} target="_blank" rel="noreferrer">
            GitHub
          </a>
          <a href={`${GITHUB_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer">
            MIT
          </a>
          <button type="button" className="demo-btn" onClick={() => setDark((d) => !d)}>
            {dark ? '☀ Light' : '🌙 Dark'}
          </button>
        </div>
      </nav>

      <header className="demo-hero">
        <p className="demo-hero__eyebrow">React · Vue · TypeScript</p>
        <h1>Enterprise data grid,<br />open source</h1>
        <p>
          Headless core with React &amp; Vue adapters. Virtual scroll, sort, filter, group, pin,
          tree data, edit, and export — built for real app workloads.
        </p>
        <div className="demo-hero__actions">
          <a className="demo-btn demo-btn--primary" href="#live-demo">
            Try live demo
          </a>
          <a className="demo-btn" href={STORYBOOK_URL}>
            Component docs
          </a>
          <a className="demo-btn" href={GITHUB_URL} target="_blank" rel="noreferrer">
            View source
          </a>
        </div>
        <div className="demo-hero__screenshots">
          {screenshots.map((shot) => (
            <figure key={shot.caption} className="demo-screenshot">
              <img src={shot.src} alt={shot.alt} loading="lazy" />
              <figcaption>{shot.caption}</figcaption>
            </figure>
          ))}
        </div>
      </header>

      <section className="demo-section">
        <h2>Built for real workloads</h2>
        <p>Everything you'd expect from an internal design-system grid — without the vendor lock-in.</p>
        <div className="demo-features">
          {features.map((f) => (
            <article key={f.title} className="demo-feature">
              <h3>{f.title}</h3>
              <p>{f.desc}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="live-demo" className="demo-grid-section">
        <div className="demo-section">
          <h2>Live demo</h2>
          <p>
            {data.length.toLocaleString()} rows · Column filters, sorting, selection, inline edit
            (double-click), undo/redo, CSV export. Toggle dark mode in the nav.
          </p>
          <div className="demo-grid-toolbar">
            <button
              type="button"
              className={`demo-btn ${batchEditMode ? 'demo-btn--primary' : ''}`}
              onClick={() => setBatchEditMode((v) => !v)}
            >
              Batch edit: {batchEditMode ? 'On' : 'Off'}
            </button>
            <button
              type="button"
              className={`demo-btn ${groupByDept ? 'demo-btn--primary' : ''}`}
              onClick={() => setGroupByDept((v) => !v)}
            >
              Group by Department
            </button>
            <button
              type="button"
              className={`demo-btn ${showDetails ? 'demo-btn--primary' : ''}`}
              onClick={() => setShowDetails((v) => !v)}
            >
              Row details
            </button>
            <button
              type="button"
              className={`demo-btn ${rtl ? 'demo-btn--primary' : ''}`}
              onClick={() => setRtl((v) => !v)}
            >
              RTL ({rtl ? 'rtl' : 'ltr'})
            </button>
            {selectedCount > 0 && (
              <span className="demo-selection-count">
                {selectedCount} row{selectedCount !== 1 ? 's' : ''} selected
              </span>
            )}
            {lastAudit && (
              <span className="demo-selection-count">
                Last audit: <strong>{lastAudit.type}</strong>
              </span>
            )}
          </div>
          <DataGrid
            data={data}
            columns={demoColumns}
            getRowId={(row) => row.id}
            enableRowSelection
            enableGrouping
            grouping={grouping}
            enableColumnResizing
            enableGlobalFilter
            showColumnFilters
            showSummaryFooter
            batchEditMode={batchEditMode}
            dir={rtl ? 'rtl' : 'ltr'}
            auditActorId="demo-visitor"
            onAuditEvent={setLastAudit}
            renderDetailPanel={
              showDetails
                ? ({ row }) => (
                    <div style={{ display: 'flex', gap: 24, fontSize: 13 }}>
                      <span><strong>Email:</strong> {row.email}</span>
                      <span><strong>Role:</strong> {row.role}</span>
                      <span><strong>Location:</strong> {row.location}</span>
                      <span><strong>Start Date:</strong> {row.startDate}</span>
                    </div>
                  )
                : undefined
            }
            dark={dark}
            height={560}
            onCellEdit={handleCellEdit}
            onBatchCommit={handleBatchCommit}
            onRowSelectionChange={setSelection}
          />
        </div>
      </section>

      <footer className="demo-footer">
        <p>
          <a href={GITHUB_URL}>Open-Source Data Grid Design System</a>
          {' · '}
          <a href={STORYBOOK_URL}>Storybook</a>
          {' · '}
          MIT License
        </p>
        <p className="demo-footer__meta">@zineddinebk/grid-react · pnpm · Turborepo · Vitest · Playwright</p>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

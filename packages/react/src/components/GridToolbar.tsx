import { useState, useSyncExternalStore } from 'react';
import type { GridStore, Density } from '@zineddinebk/grid-core';
import {
  downloadCsv,
  exportToCsv,
  getOrderedColumns,
  processGridData,
} from '@zineddinebk/grid-core';
import { ColumnFilterBar } from './ColumnFilterBar';

interface GridToolbarProps<T> {
  store: { getState: () => GridStore<T>; subscribe: (fn: () => void) => () => void };
  flatData?: T[];
  className?: string;
  showExport?: boolean;
  showGlobalFilter?: boolean;
  showColumnFilters?: boolean;
  showColumnChooser?: boolean;
  showDensity?: boolean;
  showUndoRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onBatchCommit?: (edits: import('@zineddinebk/grid-core').EditAction[]) => void;
}

export function GridToolbar<T>({
  store,
  flatData,
  className = '',
  showExport = true,
  showGlobalFilter = true,
  showColumnFilters = true,
  showColumnChooser = true,
  showDensity = true,
  showUndoRedo = true,
  onUndo,
  onRedo,
  onBatchCommit,
}: GridToolbarProps<T>) {
  const state = useSyncExternalStore(
    (cb) => store.subscribe(cb),
    () => store.getState(),
    () => store.getState(),
  );
  const [chooserOpen, setChooserOpen] = useState(false);
  const canUndo = state.editHistory.past.length > 0;
  const canRedo = state.editHistory.future.length > 0;
  const pendingCount = Object.values(state.pendingEdits).reduce(
    (sum, cols) => sum + Object.keys(cols).length,
    0,
  );

  return (
    <div className={`osdg-toolbar-wrap ${className}`}>
      <div className="osdg-toolbar" role="toolbar" aria-label="Grid toolbar">
        {showGlobalFilter && state.enableGlobalFilter && (
          <input
            type="search"
            className="osdg-input"
            placeholder={state.labels.searchPlaceholder}
            value={state.globalFilter}
            onChange={(e) => state.setGlobalFilter(e.target.value)}
            aria-label="Global search"
          />
        )}

        <div style={{ flex: 1 }} />

        {state.batchEditMode && pendingCount > 0 && (
          <>
            <button
              type="button"
              className="osdg-btn osdg-btn--primary"
              onClick={() => {
                const edits = state.commitAllEdits();
                onBatchCommit?.(edits);
              }}
            >
              {state.labels.save} ({pendingCount})
            </button>
            <button
              type="button"
              className="osdg-btn"
              onClick={() => state.discardAllEdits()}
            >
              {state.labels.discard}
            </button>
          </>
        )}

        {showUndoRedo && (
          <>
            <button
              type="button"
              className="osdg-btn"
              disabled={!canUndo}
              onClick={onUndo}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
            >
              {state.labels.undo}
            </button>
            <button
              type="button"
              className="osdg-btn"
              disabled={!canRedo}
              onClick={onRedo}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
            >
              {state.labels.redo}
            </button>
          </>
        )}

        {showDensity && (
          <select
            className="osdg-input"
            value={state.density}
            onChange={(e) => state.setDensity(e.target.value as Density)}
            aria-label="Row density"
          >
            <option value="compact">{state.labels.densityCompact}</option>
            <option value="default">{state.labels.densityDefault}</option>
            <option value="comfortable">{state.labels.densityComfortable}</option>
          </select>
        )}

        {showColumnChooser && (
          <div className="osdg-menu-wrap">
            <button
              type="button"
              className="osdg-btn"
              aria-expanded={chooserOpen}
              aria-label="Toggle columns"
              onClick={() => setChooserOpen((o) => !o)}
            >
              {state.labels.columns}
            </button>
            {chooserOpen && (
              <div className="osdg-menu" role="menu" aria-label="Column visibility">
                {state.columns.map((col) => {
                  const isVisible = state.columnVisibility[col.id] !== false;
                  return (
                    <label key={col.id} className="osdg-menu-item">
                      <input
                        type="checkbox"
                        className="osdg-checkbox"
                        checked={isVisible}
                        disabled={col.enableHiding === false}
                        onChange={() => state.toggleColumnVisibility(col.id)}
                      />
                      <span>{col.header}</span>
                    </label>
                  );
                })}
                <button
                  type="button"
                  className="osdg-menu-item"
                  onClick={() => {
                    state.resetColumns();
                    setChooserOpen(false);
                  }}
                >
                  {state.labels.resetColumns}
                </button>
              </div>
            )}
          </div>
        )}

        {showExport && state.enableExport && (
          <button
            type="button"
            className="osdg-btn osdg-btn--primary"
            onClick={async () => {
              const s = store.getState();
              const orderedCols = getOrderedColumns(s).all;
              const selectedIds = Object.entries(s.rowSelection)
                .filter(([, v]) => v)
                .map(([id]) => id);

              if (s.onExport) {
                const exportColumnIds = orderedCols
                  .filter((c) => c.enableExport !== false)
                  .map((c) => c.id);
                s.recordAuditEvent('export', {
                  mode: 'server',
                  selectedCount: selectedIds.length,
                  columnIds: exportColumnIds,
                });
                await s.onExport({
                  sorting: s.sorting,
                  columnFilters: s.columnFilters,
                  globalFilter: s.globalFilter,
                  selectedRowIds: selectedIds,
                  columnIds: exportColumnIds,
                });
                return;
              }

              const processedRows = flatData ?? processGridData(s).flatData;
              const selectedSet = new Set(selectedIds);
              const rows =
                selectedIds.length > 0
                  ? processedRows.filter((r, i) => selectedSet.has(s.getRowId(r, i)))
                  : processedRows;
              s.recordAuditEvent('export', {
                mode: 'csv',
                rowCount: rows.length,
                columnIds: orderedCols
                  .filter((c) => c.enableExport !== false)
                  .map((c) => c.id),
              });
              const csv = exportToCsv(rows, orderedCols, { delimiter: s.csvDelimiter });
              downloadCsv(csv, 'grid-export.csv');
            }}
          >
            {state.labels.exportCsv}
          </button>
        )}
      </div>

      {showColumnFilters && (
        <ColumnFilterBar store={store} columns={state.columns} />
      )}
    </div>
  );
}

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  buildPasteEdits,
  getCellValue,
  getColumnSize,
  isEditableElement,
  normalizeCellRange,
  parseTsvClipboard,
  serializeRangeToTsv,
  themeToCssVars,
  defaultDarkTheme,
  type GridOptions,
  type GridTheme,
} from '@zineddinebk/grid-core';
import { useDataGrid } from '../hooks/useDataGrid';
import { useGridKeyboard } from '../hooks/useGridKeyboard';
import { GridToolbar } from './GridToolbar';
import { GridPagination } from './GridPagination';
import { GridErrorBoundary } from './GridErrorBoundary';
import { GridHeader } from './GridHeader';
import { DataRow } from './DataRow';

export interface DataGridProps<T> extends GridOptions<T> {
  className?: string;
  dark?: boolean;
  theme?: GridTheme;
  height?: number | string;
  showToolbar?: boolean;
  showPagination?: boolean;
  showColumnFilters?: boolean;
  showSummaryFooter?: boolean;
  isLoading?: boolean;
  emptyOverlay?: ReactNode;
  errorOverlay?: ReactNode;
  onRetry?: () => void;
  renderDetailPanel?: (ctx: { row: T; rowId: string }) => ReactNode;
  detailRowHeight?: number;
  store?: import('@zineddinebk/grid-core').GridStoreInstance<T>;
  toolbar?: ReactNode;
  onCellEdit?: (rowId: string, columnId: string, value: unknown) => void;
  onBatchCommit?: (edits: import('@zineddinebk/grid-core').EditAction[]) => void;
  onRowSelectionChange?: (selection: Record<string, boolean>) => void;
}

export function DataGrid<T>({
  className = '',
  dark = false,
  theme,
  height = 500,
  showToolbar = true,
  showPagination = true,
  showColumnFilters = true,
  showSummaryFooter,
  isLoading = false,
  emptyOverlay,
  errorOverlay,
  onRetry,
  renderDetailPanel,
  detailRowHeight = 140,
  toolbar,
  onCellEdit,
  onBatchCommit,
  onRowSelectionChange,
  enableRowSelection,
  store: externalStore,
  ...gridOptions
}: DataGridProps<T>) {
  const { store, state, processed, orderedColumns, rowHeight } = useDataGrid(
    {
      ...gridOptions,
      enableRowSelection: enableRowSelection ?? false,
    },
    externalStore,
  );

  const gridId = useId();
  const parentRef = useRef<HTMLDivElement>(null);
  const [dragColumnId, setDragColumnId] = useState<string | null>(null);

  const columns = orderedColumns.all;

  const pinOffsets = useMemo(() => {
    const offsets: Record<string, number> = {};
    let leftOffset = (enableRowSelection ? 48 : 0) + (renderDetailPanel ? 36 : 0);

    for (const col of orderedColumns.left) {
      offsets[`left-${col.id}`] = leftOffset;
      leftOffset += getColumnSize(col, state.columnSizing);
    }

    let rightOffset = 0;
    for (const col of [...orderedColumns.right].reverse()) {
      offsets[`right-${col.id}`] = rightOffset;
      rightOffset += getColumnSize(col, state.columnSizing);
    }

    return offsets;
  }, [orderedColumns, state.columnSizing, enableRowSelection, renderDetailPanel]);

  const fallbackHeight = typeof height === 'number' ? height : 500;

  const rowVirtualizer = useVirtualizer({
    count: processed.rows.length,
    getScrollElement: () => parentRef.current,
    estimateSize: (index) => {
      const row = processed.rows[index];
      if (renderDetailPanel && row && state.expandedDetailRows[row.id]) {
        return rowHeight + detailRowHeight;
      }
      return rowHeight;
    },
    overscan: 10,
    initialRect: { width: 1000, height: fallbackHeight },
  });

  useEffect(() => {
    rowVirtualizer.measure();
  }, [rowVirtualizer, state.expandedDetailRows, rowHeight]);

  const handleUndo = useCallback(() => {
    const action = store.getState().undo();
    if (action) onCellEdit?.(action.rowId, action.columnId, action.previousValue);
  }, [store, onCellEdit]);

  const handleRedo = useCallback(() => {
    const action = store.getState().redo();
    if (action) onCellEdit?.(action.rowId, action.columnId, action.nextValue);
  }, [store, onCellEdit]);

  const handleStartEdit = useCallback(
    (rowId: string, columnId: string) => store.getState().setEditingCell({ rowId, columnId }),
    [store],
  );

  const handleCancelEdit = useCallback(
    () => store.getState().setEditingCell(null),
    [store],
  );

  const handleToggleGroup = useCallback(
    (groupId: string) => store.getState().toggleGroupExpanded(groupId),
    [store],
  );

  const handleToggleTreeRow = useCallback(
    (rowId: string) => store.getState().toggleTreeRowExpanded(rowId),
    [store],
  );

  const handleToggleDetail = useCallback(
    (rowId: string) => store.getState().toggleDetailRowExpanded(rowId),
    [store],
  );

  const handleFocusCell = useCallback(
    (rowIndex: number, columnIndex: number, shiftKey = false) => {
      const s = store.getState();
      const next = { rowIndex, columnIndex };
      s.setFocusedCell(next);
      if (shiftKey && s.focusedCell) {
        const anchor = s.cellRange?.start ?? s.focusedCell;
        s.setCellRange({ start: anchor, end: next });
      } else {
        s.setCellRange({ start: next, end: next });
      }
    },
    [store],
  );

  const handleCopy = useCallback(
    (e: React.ClipboardEvent) => {
      if (isEditableElement(e.target)) return;
      const s = store.getState();
      const range =
        s.cellRange ??
        (s.focusedCell ? { start: s.focusedCell, end: s.focusedCell } : null);
      if (!range) return;
      const tsv = serializeRangeToTsv(processed.rows, columns, range);
      if (!tsv) return;
      e.preventDefault();
      e.clipboardData?.setData('text/plain', tsv);
    },
    [store, processed.rows, columns],
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      if (isEditableElement(e.target)) return;
      const text = e.clipboardData?.getData('text/plain');
      if (!text) return;
      const s = store.getState();
      const anchor = s.cellRange
        ? (() => {
            const { minRow, minCol } = normalizeCellRange(s.cellRange);
            return { rowIndex: minRow, columnIndex: minCol };
          })()
        : (s.focusedCell ?? { rowIndex: 0, columnIndex: 0 });
      const matrix = parseTsvClipboard(text);
      const edits = buildPasteEdits({ rows: processed.rows, columns, anchor, matrix });
      if (edits.length === 0) return;
      e.preventDefault();
      for (const edit of edits) {
        if (edit.error) {
          s.setCellError(edit.rowId, edit.columnId, edit.error);
          continue;
        }
        s.commitCellEdit(edit.rowId, edit.columnId, edit.nextValue, edit.previousValue);
        if (!s.batchEditMode) {
          onCellEdit?.(edit.rowId, edit.columnId, edit.nextValue);
        }
      }
    },
    [store, processed.rows, columns, onCellEdit],
  );

  const { handleKeyDown } = useGridKeyboard({
    store,
    processedRows: processed.rows,
    orderedColumns: columns,
    onEdit: handleStartEdit,
    onUndo: handleUndo,
    onRedo: handleRedo,
  });

  const getSortDirection = useCallback(
    (columnId: string): 'asc' | 'desc' | false => {
      const sort = state.sorting.find((s) => s.id === columnId);
      if (!sort) return false;
      return sort.desc ? 'desc' : 'asc';
    },
    [state.sorting],
  );

  const handleToggleSelection = useCallback(
    (rowId: string, shiftKey = false) => {
      const ids = processed.rows.filter((r) => r.original != null).map((r) => r.id);
      store.getState().selectRowWithRange(rowId, shiftKey, ids);
      onRowSelectionChange?.(store.getState().rowSelection);
    },
    [store, processed.rows, onRowSelectionChange],
  );

  const handleToggleSelectAll = useCallback(() => {
    const ids = processed.rows.filter((r) => r.original != null).map((r) => r.id);
    store.getState().toggleAllRowsSelected(ids);
    onRowSelectionChange?.(store.getState().rowSelection);
  }, [store, processed.rows, onRowSelectionChange]);

  const handleCommitEdit = useCallback(
    (rowId: string, columnId: string, value: unknown) => {
      const s = store.getState();
      const row = processed.rowMap.get(rowId);
      const col = s.columns.find((c) => c.id === columnId);
      if (row && col?.validate) {
        const validationError = col.validate(value, row);
        if (validationError) {
          s.setCellError(rowId, columnId, validationError);
          s.setEditingCell(null);
          return;
        }
      }
      const prev = row && col ? getCellValue(row, col) : undefined;
      s.commitCellEdit(rowId, columnId, value, prev);
      if (!s.batchEditMode) {
        onCellEdit?.(rowId, columnId, value);
      }
    },
    [store, onCellEdit, processed.rowMap],
  );

  const handleDropColumn = useCallback(
    (targetColumnId: string) => {
      if (!dragColumnId || dragColumnId === targetColumnId) return;
      store.getState().reorderColumn(dragColumnId, targetColumnId);
      setDragColumnId(null);
    },
    [dragColumnId, store],
  );

  const gridThemeStyle = useMemo(() => {
    const t = theme ?? (dark ? defaultDarkTheme : undefined);
    return t ? themeToCssVars(t) : undefined;
  }, [theme, dark]);

  const leftPinnedLastId = orderedColumns.left.at(-1)?.id;
  const rightPinnedFirstId = orderedColumns.right[0]?.id;

  const densityClass =
    state.density === 'compact'
      ? 'osdg-density-compact'
      : state.density === 'comfortable'
        ? 'osdg-density-comfortable'
        : '';

  const tableWidth = useMemo(() => {
    let total = (enableRowSelection ? 48 : 0) + (renderDetailPanel ? 36 : 0);
    for (const col of columns) {
      total += getColumnSize(col, state.columnSizing);
    }
    return total;
  }, [columns, state.columnSizing, enableRowSelection, renderDetailPanel]);

  const activeError = gridOptions.error ?? state.error;
  const hasActiveFilters = state.columnFilters.length > 0 || state.globalFilter.trim() !== '';
  const isEmpty = processed.rows.length === 0 && !isLoading && !state.isLoading && activeError == null;
  const hasSummaryFooter = showSummaryFooter ?? columns.some((c) => c.aggregate != null);
  const focusedRow = state.focusedCell ? processed.rows[state.focusedCell.rowIndex] : undefined;
  const isFocusedGroupHeader = focusedRow?.type === 'group' && !focusedRow.original;
  const activeDescendantId = state.focusedCell
    ? `${gridId}-cell-${state.focusedCell.rowIndex}-${isFocusedGroupHeader ? 0 : state.focusedCell.columnIndex}`
    : undefined;

  return (
    <div
      className={`osdg-grid ${dark ? 'osdg-grid--dark' : ''} ${densityClass} ${className}`}
      dir={state.dir}
      style={{ height, ...gridThemeStyle }}
      role="grid"
      aria-rowcount={processed.rowCount}
      aria-colcount={columns.length}
      aria-busy={isLoading || state.isLoading}
      aria-activedescendant={activeDescendantId}
      onKeyDown={handleKeyDown}
      onCopy={handleCopy}
      onPaste={handlePaste}
      tabIndex={0}
    >
      {showToolbar &&
        (toolbar ?? (
          <GridToolbar
            store={store}
            flatData={processed.flatData}
            showColumnFilters={showColumnFilters}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onBatchCommit={onBatchCommit}
          />
        ))}

      <GridErrorBoundary onError={state.onError}>
        <div ref={parentRef} className="osdg-table-wrapper" style={{ position: 'relative' }}>
          {(isLoading || state.isLoading) && (
            <div className="osdg-loading-overlay" role="status" aria-live="polite">
              <div className="osdg-loading-spinner" />
              {state.labels.loading}
            </div>
          )}
          {activeError != null && !isLoading && !state.isLoading && (
            errorOverlay ?? (
              <div className="osdg-error-overlay" role="alert">
                <span>
                  {activeError instanceof Error ? activeError.message : String(activeError)}
                </span>
                {onRetry && (
                  <button type="button" className="osdg-btn" onClick={onRetry}>
                    {state.labels.retry}
                  </button>
                )}
              </div>
            )
          )}
          <table className="osdg-table" style={{ width: tableWidth, minWidth: '100%' }}>
            <GridHeader
              columns={columns}
              columnSizing={state.columnSizing}
              enableRowSelection={!!enableRowSelection}
              enableDetailPanel={!!renderDetailPanel}
              enableColumnResizing={state.enableColumnResizing}
              processedRows={processed.rows}
              rowSelection={state.rowSelection}
              pinOffsets={pinOffsets}
              leftPinnedLastId={leftPinnedLastId}
              rightPinnedFirstId={rightPinnedFirstId}
              store={store}
              getSortDirection={getSortDirection}
              onToggleSelectAll={handleToggleSelectAll}
              onDragStart={setDragColumnId}
              onDropColumn={handleDropColumn}
            />
            <tbody
              style={{
                height: `${rowVirtualizer.getTotalSize()}px`,
                position: 'relative',
              }}
            >
              {rowVirtualizer.getVirtualItems().map((virtualRow) => {
                const rowModel = processed.rows[virtualRow.index];
                return (
                  <DataRow
                    key={rowModel.id}
                    rowModel={rowModel}
                    rowIndex={virtualRow.index}
                    columns={columns}
                    columnSizing={state.columnSizing}
                    rowSelection={state.rowSelection}
                    enableRowSelection={!!enableRowSelection}
                    editingCell={state.editingCell}
                    focusedCell={state.focusedCell}
                    gridId={gridId}
                    cellRange={state.cellRange}
                    pendingEdits={state.pendingEdits}
                    editErrors={state.editErrors}
                    onToggleSelection={handleToggleSelection}
                    onFocusCell={handleFocusCell}
                    onStartEdit={handleStartEdit}
                    onCommitEdit={handleCommitEdit}
                    onCancelEdit={handleCancelEdit}
                    onToggleGroup={handleToggleGroup}
                    onToggleTreeRow={handleToggleTreeRow}
                    renderDetailPanel={renderDetailPanel}
                    isDetailExpanded={!!state.expandedDetailRows[rowModel.id]}
                    onToggleDetail={handleToggleDetail}
                    detailHeight={detailRowHeight}
                    pinOffsets={pinOffsets}
                    leftPinnedLastId={leftPinnedLastId}
                    rightPinnedFirstId={rightPinnedFirstId}
                    rowHeight={rowHeight}
                    translateY={virtualRow.start}
                    onError={state.onError}
                  />
                );
              })}
            </tbody>
            {hasSummaryFooter && (
              <tfoot className="osdg-footer">
                <tr role="row">
                  {renderDetailPanel && (
                    <td
                      className="osdg-cell"
                      style={{ width: 36, minWidth: 36, maxWidth: 36 }}
                    />
                  )}
                  {enableRowSelection && (
                    <td
                      className={`osdg-cell osdg-cell--pinned-left ${!leftPinnedLastId ? 'osdg-cell--pinned-left-last' : ''}`}
                      style={{
                        width: 48,
                        minWidth: 48,
                        maxWidth: 48,
                        insetInlineStart: renderDetailPanel ? 36 : 0,
                        '--osdg-pin-start': renderDetailPanel ? '36px' : '0px',
                      } as React.CSSProperties}
                    />
                  )}
                  {columns.map((column) => {
                    const width = getColumnSize(column, state.columnSizing);
                    const val = processed.summary[column.id];
                    const pinLeft = pinOffsets[`left-${column.id}`];
                    const pinRight = pinOffsets[`right-${column.id}`];
                    let pinClass = '';
                    const style: React.CSSProperties & Record<string, string | number> = {
                      width,
                      minWidth: width,
                      maxWidth: width,
                    };
                    if (pinLeft != null) {
                      pinClass = 'osdg-cell--pinned-left';
                      if (column.id === leftPinnedLastId) pinClass += ' osdg-cell--pinned-left-last';
                      style.insetInlineStart = pinLeft;
                      style['--osdg-pin-start'] = `${pinLeft}px`;
                    }
                    if (pinRight != null) {
                      pinClass = 'osdg-cell--pinned-right';
                      if (column.id === rightPinnedFirstId) pinClass += ' osdg-cell--pinned-right-first';
                      style.insetInlineEnd = pinRight;
                      style['--osdg-pin-end'] = `${pinRight}px`;
                    }
                    return (
                      <td key={column.id} className={`osdg-cell ${pinClass}`} style={style} role="gridcell">
                        {val !== undefined && val !== null
                          ? `${column.aggregateLabel ? `${column.aggregateLabel}: ` : ''}${String(val)}`
                          : ''}
                      </td>
                    );
                  })}
                </tr>
              </tfoot>
            )}
          </table>
          {isEmpty && (
            emptyOverlay ?? (
              <div className="osdg-empty-overlay" role="status">
                <span>
                  {hasActiveFilters ? state.labels.noMatchingRows : state.labels.noRows}
                </span>
                {hasActiveFilters && (
                  <button
                    type="button"
                    className="osdg-btn"
                    onClick={() => {
                      store.getState().setGlobalFilter('');
                      store.getState().setColumnFilters([]);
                    }}
                  >
                    {state.labels.clearFilters}
                  </button>
                )}
              </div>
            )
          )}
        </div>
      </GridErrorBoundary>

      {showPagination && (
        <GridPagination
          store={store}
          pageCount={processed.pageCount}
          rowCount={processed.rowCount}
        />
      )}
    </div>
  );
}

export { GridToolbar } from './GridToolbar';
export { GridPagination } from './GridPagination';

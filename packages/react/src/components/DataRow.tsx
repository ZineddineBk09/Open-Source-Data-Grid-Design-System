import { Fragment, memo, useRef, useState, type ReactNode } from 'react';
import {
  coerceCellValue,
  getColumnSize,
  isCellEditable,
  isCellInRange,
  safeGetCellValue,
  type CellRange,
  type ColumnDef,
  type RowModel,
} from '@zineddinebk/grid-core';

interface CellEditorProps<T> {
  row: T;
  column: ColumnDef<T>;
  value: unknown;
  onCommit: (value: unknown) => void;
  onCancel: () => void;
}

function DefaultCellEditor<T>({ row, column, value, onCommit, onCancel }: CellEditorProps<T>) {
  const [editValue, setEditValue] = useState(String(value ?? ''));
  const cancelledRef = useRef(false);

  const commit = () => {
    if (cancelledRef.current) return;
    onCommit(coerceCellValue(editValue, column, row, value));
  };

  return (
    <input
      className="osdg-input"
      style={{ width: '100%' }}
      value={editValue}
      autoFocus
      onChange={(e) => setEditValue(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commit();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancelledRef.current = true;
          onCancel();
        }
      }}
    />
  );
}

export interface DataRowProps<T> {
  rowModel: RowModel<T>;
  rowIndex: number;
  columns: ColumnDef<T>[];
  columnSizing: Record<string, number>;
  rowSelection: Record<string, boolean>;
  enableRowSelection: boolean;
  editingCell: { rowId: string; columnId: string } | null;
  focusedCell?: { rowIndex: number; columnIndex: number } | null;
  gridId?: string;
  cellRange?: CellRange | null;
  pendingEdits?: Record<string, Record<string, unknown>>;
  editErrors?: Record<string, string>;
  onToggleSelection: (rowId: string, shiftKey?: boolean) => void;
  onFocusCell?: (rowIndex: number, columnIndex: number, shiftKey?: boolean) => void;
  onStartEdit: (rowId: string, columnId: string) => void;
  onCommitEdit: (rowId: string, columnId: string, value: unknown) => void;
  onCancelEdit: () => void;
  onToggleGroup: (groupId: string) => void;
  onToggleTreeRow?: (rowId: string) => void;
  renderDetailPanel?: (ctx: { row: T; rowId: string }) => ReactNode;
  isDetailExpanded?: boolean;
  onToggleDetail?: (rowId: string) => void;
  detailHeight?: number;
  pinOffsets: Record<string, number>;
  leftPinnedLastId?: string;
  rightPinnedFirstId?: string;
  rowHeight: number;
  translateY?: number;
  onError?: (error: unknown, context?: string) => void;
  style?: React.CSSProperties;
}

export const DataRow = memo(function DataRowInner<T>({
  rowModel,
  rowIndex,
  columns,
  columnSizing,
  rowSelection,
  enableRowSelection,
  editingCell,
  focusedCell = null,
  gridId = 'osdg',
  cellRange = null,
  pendingEdits,
  editErrors,
  onToggleSelection,
  onFocusCell,
  onStartEdit,
  onCommitEdit,
  onCancelEdit,
  onToggleGroup,
  onToggleTreeRow,
  renderDetailPanel,
  isDetailExpanded = false,
  onToggleDetail,
  detailHeight = 140,
  pinOffsets,
  leftPinnedLastId,
  rightPinnedFirstId,
  rowHeight,
  translateY,
  onError,
  style,
}: DataRowProps<T>) {
  const shiftPressedRef = useRef(false);
  const isGroupingHeader = rowModel.type === 'group' && !rowModel.original;
  const isSelected = !!rowSelection[rowModel.id];
  const rowStyle: React.CSSProperties =
    translateY !== undefined
      ? {
          height: rowHeight,
          position: 'absolute',
          top: 0,
          insetInlineStart: 0,
          width: '100%',
          transform: `translateY(${translateY}px)`,
          ...style,
        }
      : { height: rowHeight, ...style };

  const detailCols = renderDetailPanel ? 1 : 0;
  if (isGroupingHeader) {
    const isFocusedGroup = focusedCell?.rowIndex === rowIndex;
    const aggEntries = rowModel.aggregations
      ? columns
          .filter((c) => rowModel.aggregations?.[c.id] !== undefined)
          .map((c) => `${c.aggregateLabel ?? c.header}: ${String(rowModel.aggregations![c.id])}`)
      : [];
    return (
      <tr
        className="osdg-row osdg-row--group"
        style={rowStyle}
        role="row"
        aria-rowindex={rowIndex + 1}
      >
        <td
          id={`${gridId}-cell-${rowIndex}-0`}
          className={`osdg-cell ${isFocusedGroup ? 'osdg-cell--focused' : ''}`}
          colSpan={columns.length + (enableRowSelection ? 1 : 0) + detailCols}
          style={{ paddingInlineStart: `${12 + rowModel.depth * 20}px`, cursor: 'pointer' }}
          tabIndex={0}
          aria-expanded={rowModel.isExpanded !== false}
          onClick={() => onToggleGroup(rowModel.id)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onToggleGroup(rowModel.id);
            }
          }}
          role="gridcell"
        >
          <span style={{ marginInlineEnd: 8 }}>{rowModel.isExpanded !== false ? '▼' : '▶'}</span>
          <span>{String(rowModel.groupValue ?? rowModel.id)}</span>
          {rowModel.groupCount != null && (
            <span style={{ marginInlineStart: 8, opacity: 0.7, fontWeight: 400 }}>
              ({rowModel.groupCount})
            </span>
          )}
          {aggEntries.length > 0 && (
            <span style={{ marginInlineStart: 12, opacity: 0.75, fontWeight: 400, fontSize: '0.9em' }}>
              {aggEntries.join(' · ')}
            </span>
          )}
        </td>
      </tr>
    );
  }

  const row = rowModel.original!;
  const isTreeParent = rowModel.type === 'group' && rowModel.original != null;
  const depthPad = rowModel.depth * 20;

  return (
    <Fragment>
      <tr
        className={`osdg-row ${isSelected ? 'osdg-row--selected' : ''}`}
        style={rowStyle}
        role="row"
        aria-rowindex={rowIndex + 1}
        aria-selected={isSelected}
      >
        {renderDetailPanel && (
          <td
            className="osdg-cell"
            style={{ width: 36, minWidth: 36, maxWidth: 36, textAlign: 'center' }}
            role="gridcell"
          >
            <button
              type="button"
              className="osdg-header-menu-btn"
              aria-label={isDetailExpanded ? 'Collapse details' : 'Expand details'}
              aria-expanded={isDetailExpanded}
              onClick={() => onToggleDetail?.(rowModel.id)}
            >
              {isDetailExpanded ? '▼' : '▶'}
            </button>
          </td>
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
              textAlign: 'center',
            } as React.CSSProperties}
            role="gridcell"
          >
          <input
            type="checkbox"
            className="osdg-checkbox"
            checked={isSelected}
            onClick={(e) => {
              shiftPressedRef.current = e.shiftKey;
            }}
            onChange={() => {
              onToggleSelection(rowModel.id, shiftPressedRef.current);
              shiftPressedRef.current = false;
            }}
            aria-label={`Select row ${rowModel.id}`}
          />
        </td>
      )}
      {columns.map((column, colIndex) => {
        const rawValue = safeGetCellValue(row, column, onError);
        const stagedValue = pendingEdits?.[rowModel.id]?.[column.id];
        const isDirty = stagedValue !== undefined;
        const value = isDirty ? stagedValue : rawValue;
        const cellError = editErrors?.[`${rowModel.id}::${column.id}`];
        const inRange = isCellInRange(rowIndex, colIndex, cellRange);
        const isFocused =
          focusedCell?.rowIndex === rowIndex && focusedCell?.columnIndex === colIndex;
        const cellDomId = `${gridId}-cell-${rowIndex}-${colIndex}`;
        const isEditing =
          editingCell?.rowId === rowModel.id && editingCell?.columnId === column.id;
        const width = getColumnSize(column, columnSizing);
        const pinLeft = pinOffsets[`left-${column.id}`];
        const pinRight = pinOffsets[`right-${column.id}`];
        let pinClass = '';
        const cellStyle: React.CSSProperties & Record<string, string | number | undefined> = {
          width,
          minWidth: width,
          maxWidth: width,
        };
        if (colIndex === 0) cellStyle.paddingInlineStart = `${12 + depthPad}px`;

        if (pinLeft != null) {
          pinClass = 'osdg-cell--pinned-left';
          if (column.id === leftPinnedLastId) pinClass += ' osdg-cell--pinned-left-last';
          cellStyle.insetInlineStart = pinLeft;
          cellStyle['--osdg-pin-start'] = `${pinLeft}px`;
        }
        if (pinRight != null) {
          pinClass = 'osdg-cell--pinned-right';
          if (column.id === rightPinnedFirstId) pinClass += ' osdg-cell--pinned-right-first';
          cellStyle.insetInlineEnd = pinRight;
          cellStyle['--osdg-pin-end'] = `${pinRight}px`;
        }

        return (
          <td
            key={column.id}
            id={cellDomId}
            className={`osdg-cell ${pinClass} ${isDirty ? 'osdg-cell--dirty' : ''} ${cellError ? 'osdg-cell--invalid' : ''} ${inRange ? 'osdg-cell--in-range' : ''} ${isFocused ? 'osdg-cell--focused' : ''}`}
            style={cellStyle}
            role="gridcell"
            aria-colindex={colIndex + 1}
            aria-selected={isFocused || undefined}
            title={cellError}
            aria-invalid={cellError ? true : undefined}
            onClick={(e) => onFocusCell?.(rowIndex, colIndex, e.shiftKey)}
            onDoubleClick={() => {
              if (isCellEditable(row, column, rowIndex)) {
                onStartEdit(rowModel.id, column.id);
              }
            }}
          >
            {isEditing ? (
              column.editCell ? (
                column.editCell({
                  row,
                  rowIndex,
                  columnId: column.id,
                  value,
                  getValue: () => value,
                  onCommit: (v) => onCommitEdit(rowModel.id, column.id, v),
                  onCancel: onCancelEdit,
                }) as ReactNode
              ) : (
                <DefaultCellEditor
                  row={row}
                  column={column}
                  value={value}
                  onCommit={(v) => onCommitEdit(rowModel.id, column.id, v)}
                  onCancel={onCancelEdit}
                />
              )
            ) : column.cell ? (
              (column.cell({
                row,
                rowIndex,
                columnId: column.id,
                value,
                getValue: () => value,
              }) as ReactNode)
            ) : (
              <>
                {isTreeParent && colIndex === 0 && (
                  <span
                    role="button"
                    tabIndex={0}
                    style={{ marginInlineEnd: 8, cursor: 'pointer' }}
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleTreeRow?.(rowModel.id);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onToggleTreeRow?.(rowModel.id);
                      }
                    }}
                    aria-label={rowModel.isExpanded !== false ? 'Collapse row' : 'Expand row'}
                  >
                    {rowModel.isExpanded !== false ? '▼' : '▶'}
                  </span>
                )}
                {String(
                  column.valueFormatter
                    ? column.valueFormatter({
                        row,
                        rowIndex,
                        columnId: column.id,
                        value,
                        getValue: () => value,
                      })
                    : (value ?? ''),
                )}
              </>
            )}
          </td>
        );
      })}
      </tr>
      {renderDetailPanel && isDetailExpanded && (
        <tr
          className="osdg-detail-row"
          style={
            translateY !== undefined
              ? {
                  height: detailHeight,
                  position: 'absolute',
                  top: 0,
                  insetInlineStart: 0,
                  width: '100%',
                  transform: `translateY(${translateY + rowHeight}px)`,
                }
              : { height: detailHeight }
          }
        >
          <td
            className="osdg-detail-cell"
            colSpan={columns.length + (enableRowSelection ? 1 : 0) + 1}
          >
            {renderDetailPanel({ row, rowId: rowModel.id })}
          </td>
        </tr>
      )}
    </Fragment>
  );
}) as <T>(props: DataRowProps<T>) => ReactNode;

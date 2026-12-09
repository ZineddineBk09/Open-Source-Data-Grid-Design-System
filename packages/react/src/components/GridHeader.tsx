import { useState } from 'react';
import type { ColumnDef, GridStore, RowModel } from '@zineddinebk/grid-core';
import { getColumnSize } from '@zineddinebk/grid-core';
import { useColumnResize } from '../hooks/useColumnResize';

function SortIndicator({ direction }: { direction: 'asc' | 'desc' | false }) {
  if (!direction) return <span style={{ opacity: 0.3, marginInlineStart: 4 }}>↕</span>;
  return <span style={{ marginInlineStart: 4 }}>{direction === 'asc' ? '↑' : '↓'}</span>;
}

interface HeaderCellProps<T> {
  column: ColumnDef<T>;
  colIndex: number;
  columnCount: number;
  width: number;
  sortDirection: 'asc' | 'desc' | false;
  pinPosition: 'left' | 'right' | false;
  menuOpen: boolean;
  onToggleMenu: () => void;
  onCloseMenu: () => void;
  onSort: (e: React.MouseEvent) => void;
  store: { getState: () => GridStore<T> };
  enableResizing: boolean;
  pinClass?: string;
  pinLeft?: number;
  pinRight?: number;
  draggable?: boolean;
  onDragStart?: (e: React.DragEvent) => void;
  onDragOver?: (e: React.DragEvent) => void;
  onDrop?: (e: React.DragEvent) => void;
}

function HeaderCell<T>({
  column,
  colIndex,
  columnCount,
  width,
  sortDirection,
  pinPosition,
  menuOpen,
  onToggleMenu,
  onCloseMenu,
  onSort,
  store,
  enableResizing,
  pinClass = '',
  pinLeft,
  pinRight,
  draggable,
  onDragStart,
  onDragOver,
  onDrop,
}: HeaderCellProps<T>) {
  const { onPointerDown } = useColumnResize({
    columnId: column.id,
    store: store as { getState: () => GridStore<unknown> },
    minSize: column.minSize,
    maxSize: column.maxSize,
  });

  const sortable = column.enableSorting !== false;
  const style: React.CSSProperties & Record<string, string | number> = {
    width,
    minWidth: width,
    maxWidth: width,
  };
  if (pinLeft != null) {
    style.insetInlineStart = pinLeft;
    style['--osdg-pin-start'] = `${pinLeft}px`;
  }
  if (pinRight != null) {
    style.insetInlineEnd = pinRight;
    style['--osdg-pin-end'] = `${pinRight}px`;
  }

  return (
    <th
      className={`osdg-header-cell ${sortable ? 'osdg-header-cell--sortable' : ''} ${pinClass} ${menuOpen ? 'osdg-header-cell--menu-open' : ''}`}
      style={style}
      onClick={sortable ? onSort : undefined}
      role="columnheader"
      aria-colindex={colIndex + 1}
      aria-sort={
        sortDirection === 'asc' ? 'ascending' : sortDirection === 'desc' ? 'descending' : 'none'
      }
      draggable={draggable}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDrop={onDrop}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{column.header}</span>
        {sortable && <SortIndicator direction={sortDirection} />}
        <button
          type="button"
          className="osdg-header-menu-btn"
          aria-label={`Column menu for ${column.header}`}
          aria-expanded={menuOpen}
          onClick={(e) => {
            e.stopPropagation();
            onToggleMenu();
          }}
        >
          ⋮
        </button>
      </div>
      {menuOpen && (
        <div
          className="osdg-menu"
          role="menu"
          aria-label={`${column.header} actions`}
          onClick={(e) => e.stopPropagation()}
        >
          {sortable && (
            <>
              <button
                type="button"
                className="osdg-menu-item"
                onClick={() => {
                  store.getState().setSorting([{ id: column.id, desc: false }]);
                  onCloseMenu();
                }}
              >
                Sort ascending
              </button>
              <button
                type="button"
                className="osdg-menu-item"
                onClick={() => {
                  store.getState().setSorting([{ id: column.id, desc: true }]);
                  onCloseMenu();
                }}
              >
                Sort descending
              </button>
            </>
          )}
          <button
            type="button"
            className="osdg-menu-item"
            onClick={() => {
              store.getState().pinColumn(column.id, pinPosition === 'left' ? false : 'left');
              onCloseMenu();
            }}
          >
            {pinPosition === 'left' ? 'Unpin from left' : 'Pin left'}
          </button>
          <button
            type="button"
            className="osdg-menu-item"
            onClick={() => {
              store.getState().pinColumn(column.id, pinPosition === 'right' ? false : 'right');
              onCloseMenu();
            }}
          >
            {pinPosition === 'right' ? 'Unpin from right' : 'Pin right'}
          </button>
          {column.enableHiding !== false && (
            <button
              type="button"
              className="osdg-menu-item"
              onClick={() => {
                store.getState().toggleColumnVisibility(column.id);
                onCloseMenu();
              }}
            >
              Hide column
            </button>
          )}
          {colIndex > 0 && (
            <button
              type="button"
              className="osdg-menu-item"
              onClick={() => {
                const order = store.getState().columnOrder;
                const pos = order.indexOf(column.id);
                if (pos > 0) store.getState().reorderColumn(column.id, order[pos - 1]);
                onCloseMenu();
              }}
            >
              Move left
            </button>
          )}
          {colIndex < columnCount - 1 && (
            <button
              type="button"
              className="osdg-menu-item"
              onClick={() => {
                const order = store.getState().columnOrder;
                const pos = order.indexOf(column.id);
                if (pos >= 0 && pos < order.length - 1) {
                  store.getState().reorderColumn(column.id, order[pos + 1]);
                }
                onCloseMenu();
              }}
            >
              Move right
            </button>
          )}
        </div>
      )}
      {enableResizing && column.enableResizing !== false && (
        <div
          className="osdg-resize-handle"
          onPointerDown={onPointerDown}
          onClick={(e) => e.stopPropagation()}
          role="separator"
          aria-orientation="vertical"
          aria-label={`Resize ${column.header}`}
        />
      )}
    </th>
  );
}

export interface GridHeaderProps<T> {
  columns: ColumnDef<T>[];
  columnSizing: Record<string, number>;
  enableRowSelection: boolean;
  enableDetailPanel?: boolean;
  enableColumnResizing: boolean;
  processedRows: RowModel<T>[];
  rowSelection: Record<string, boolean>;
  pinOffsets: Record<string, number>;
  leftPinnedLastId?: string;
  rightPinnedFirstId?: string;
  store: { getState: () => GridStore<T> };
  getSortDirection: (columnId: string) => 'asc' | 'desc' | false;
  onToggleSelectAll: () => void;
  onDragStart: (columnId: string) => void;
  onDropColumn: (columnId: string) => void;
}

export function GridHeader<T>({
  columns,
  columnSizing,
  enableRowSelection,
  enableDetailPanel = false,
  enableColumnResizing,
  processedRows,
  rowSelection,
  pinOffsets,
  leftPinnedLastId,
  rightPinnedFirstId,
  store,
  getSortDirection,
  onToggleSelectAll,
  onDragStart,
  onDropColumn,
}: GridHeaderProps<T>) {
  const [openMenuColId, setOpenMenuColId] = useState<string | null>(null);
  const selectableRows = processedRows.filter((r) => r.original != null);
  const allSelected =
    selectableRows.length > 0 && selectableRows.every((r) => rowSelection[r.id]);

  return (
    <thead className="osdg-header">
      <tr role="row">
        {enableDetailPanel && (
          <th
            className="osdg-header-cell"
            style={{ width: 36, minWidth: 36, maxWidth: 36 }}
            role="columnheader"
            aria-label="Row details"
          />
        )}
        {enableRowSelection && (
          <th
            className={`osdg-header-cell osdg-cell--pinned-left ${!leftPinnedLastId ? 'osdg-cell--pinned-left-last' : ''}`}
            style={{
              width: 48,
              minWidth: 48,
              maxWidth: 48,
              insetInlineStart: enableDetailPanel ? 36 : 0,
              '--osdg-pin-start': enableDetailPanel ? '36px' : '0px',
            } as React.CSSProperties}
            role="columnheader"
          >
            <input
              type="checkbox"
              className="osdg-checkbox"
              checked={allSelected}
              onChange={onToggleSelectAll}
              aria-label={store.getState().labels.selectAllRows}
            />
          </th>
        )}
        {columns.map((column, colIndex) => {
          const width = getColumnSize(column, columnSizing);
          const pinLeft = pinOffsets[`left-${column.id}`];
          const pinRight = pinOffsets[`right-${column.id}`];
          let pinClass = '';
          if (pinLeft != null) {
            pinClass = 'osdg-cell--pinned-left';
            if (column.id === leftPinnedLastId) pinClass += ' osdg-cell--pinned-left-last';
          }
          if (pinRight != null) {
            pinClass = 'osdg-cell--pinned-right';
            if (column.id === rightPinnedFirstId) pinClass += ' osdg-cell--pinned-right-first';
          }

          return (
            <HeaderCell
              key={column.id}
              column={column}
              colIndex={colIndex}
              columnCount={columns.length}
              width={width}
              sortDirection={getSortDirection(column.id)}
              pinPosition={pinLeft != null ? 'left' : pinRight != null ? 'right' : false}
              menuOpen={openMenuColId === column.id}
              onToggleMenu={() =>
                setOpenMenuColId((prev) => (prev === column.id ? null : column.id))
              }
              onCloseMenu={() => setOpenMenuColId(null)}
              onSort={(e) => store.getState().toggleSorting(column.id, e.shiftKey)}
              store={store}
              enableResizing={enableColumnResizing}
              pinClass={pinClass}
              pinLeft={pinLeft}
              pinRight={pinRight}
              draggable
              onDragStart={() => onDragStart(column.id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => onDropColumn(column.id)}
            />
          );
        })}
      </tr>
    </thead>
  );
}

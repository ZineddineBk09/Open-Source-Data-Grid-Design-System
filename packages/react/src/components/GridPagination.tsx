import { useCallback, useSyncExternalStore } from 'react';
import type { GridStore } from '@zineddinebk/grid-core';

interface GridPaginationProps<T> {
  store: { getState: () => GridStore<T>; subscribe?: (fn: () => void) => () => void };
  pageCount?: number;
  rowCount?: number;
}

const noopSubscribe = () => () => {};

export function GridPagination<T>({ store, pageCount: propPageCount, rowCount: propRowCount }: GridPaginationProps<T>) {
  const subscribe = useCallback(
    (cb: () => void) => (store.subscribe ? store.subscribe(cb) : noopSubscribe()),
    [store],
  );
  const state = useSyncExternalStore(
    subscribe,
    () => store.getState(),
    () => store.getState(),
  );

  const safePageSize = Math.max(1, state.pagination.pageSize);
  const rowCount = propRowCount ?? state.data.length;
  const pageCount = propPageCount ?? state.pageCount ?? Math.max(1, Math.ceil(rowCount / safePageSize));
  const safePageIndex = Math.max(0, Math.min(state.pagination.pageIndex, Math.max(0, pageCount - 1)));
  const start = safePageIndex * safePageSize + 1;
  const end = Math.min((safePageIndex + 1) * safePageSize, rowCount);

  return (
    <div className="osdg-pagination" role="navigation" aria-label="Pagination">
      <span>
        {rowCount > 0 ? `${start}–${end} of ${rowCount}` : 'No rows'}
      </span>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <label style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          Rows per page:
          <select
            className="osdg-input"
            value={safePageSize}
            onChange={(e) => state.setPageSize(Number(e.target.value))}
            aria-label="Rows per page"
          >
            {[10, 25, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className="osdg-btn"
          disabled={safePageIndex === 0}
          onClick={() => state.setPageIndex(0)}
          aria-label="First page"
        >
          «
        </button>
        <button
          type="button"
          className="osdg-btn"
          disabled={safePageIndex === 0}
          onClick={() => state.setPageIndex(safePageIndex - 1)}
          aria-label="Previous page"
        >
          ‹
        </button>
        <span>
          Page {safePageIndex + 1} of {pageCount}
        </span>
        <button
          type="button"
          className="osdg-btn"
          disabled={safePageIndex >= pageCount - 1}
          onClick={() => state.setPageIndex(safePageIndex + 1)}
          aria-label="Next page"
        >
          ›
        </button>
        <button
          type="button"
          className="osdg-btn"
          disabled={safePageIndex >= pageCount - 1}
          onClick={() => state.setPageIndex(pageCount - 1)}
          aria-label="Last page"
        >
          »
        </button>
      </div>
    </div>
  );
}

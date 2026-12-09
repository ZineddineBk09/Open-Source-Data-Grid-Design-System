import type { PaginationState, RowModel } from '../types';

export function applyPagination<T>(
  rows: RowModel<T>[],
  pagination: PaginationState,
): { rows: RowModel<T>[]; pageCount: number; rowCount: number; pageIndex: number } {
  const rowCount = rows.length;
  const pageSize = Math.max(1, Math.floor(pagination.pageSize) || 1);
  const pageCount = Math.max(1, Math.ceil(rowCount / pageSize));
  const pageIndex = Math.max(0, Math.min(Math.floor(pagination.pageIndex) || 0, pageCount - 1));
  const start = pageIndex * pageSize;
  const end = start + pageSize;

  return {
    rows: rows.slice(start, end),
    pageCount,
    rowCount,
    pageIndex,
  };
}

export function paginateFlatData<T>(
  data: T[],
  pagination: PaginationState,
): { data: T[]; pageCount: number; rowCount: number; pageIndex: number } {
  const rowCount = data.length;
  const pageSize = Math.max(1, Math.floor(pagination.pageSize) || 1);
  const pageCount = Math.max(1, Math.ceil(rowCount / pageSize));
  const pageIndex = Math.max(0, Math.min(Math.floor(pagination.pageIndex) || 0, pageCount - 1));
  const start = pageIndex * pageSize;
  const end = start + pageSize;

  return {
    data: data.slice(start, end),
    pageCount,
    rowCount,
    pageIndex,
  };
}

export function getSelectedRowIds(selection: Record<string, boolean>): string[] {
  return Object.entries(selection)
    .filter(([, selected]) => selected)
    .map(([id]) => id);
}

export function toggleSelectionRange(
  current: Record<string, boolean>,
  rowIds: string[],
  fromId: string,
  toId: string,
): Record<string, boolean> {
  const fromIndex = rowIds.indexOf(fromId);
  const toIndex = rowIds.indexOf(toId);
  if (fromIndex === -1 || toIndex === -1) return current;

  const start = Math.min(fromIndex, toIndex);
  const end = Math.max(fromIndex, toIndex);
  const next = { ...current };

  for (let i = start; i <= end; i++) {
    next[rowIds[i]] = true;
  }

  return next;
}

import type { GridState, RowModel } from '../types';
import { applyFilters } from '../pipeline/filter';
import { applyGrouping } from '../pipeline/group';
import { applyPagination } from '../pipeline/paginate';
import { applySorting } from '../pipeline/sort';
import { flattenTreeData } from '../pipeline/tree';

export interface ProcessedGridResult<T> {
  rows: RowModel<T>[];
  flatData: T[];
  rowMap: Map<string, T>;
  pageCount: number;
  rowCount: number;
}

const warnedDuplicateSets = new Set<string>();

function warnDuplicateRowIds<T>(rows: RowModel<T>[]): void {
  const proc = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process;
  const isDev = !proc || proc.env?.NODE_ENV !== 'production';
  if (!isDev) return;

  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.id)) {
      if (!warnedDuplicateSets.has(r.id)) {
        warnedDuplicateSets.add(r.id);
        console.warn(
          `[OSDG] Duplicate row id "${r.id}" detected. Provide a unique getRowId prop to avoid selection and rendering bugs.`,
        );
      }
      break;
    }
    seen.add(r.id);
  }
}

function buildRowMap<T>(rows: RowModel<T>[]): Map<string, T> {
  warnDuplicateRowIds(rows);
  const map = new Map<string, T>();
  for (const rowModel of rows) {
    if (rowModel.original != null) {
      map.set(rowModel.id, rowModel.original);
    }
  }
  return map;
}

export function processGridData<T>(state: GridState<T>): ProcessedGridResult<T> {
  let data = state.data;

  if (!state.manualFiltering) {
    data = applyFilters(data, state.columns, state.columnFilters, state.globalFilter);
  }

  if (!state.manualSorting) {
    data = applySorting(data, state.columns, state.sorting);
  }

  let rows: RowModel<T>[];

  if (state.enableTreeData && state.getSubRows) {
    rows = flattenTreeData(data, {
      getSubRows: state.getSubRows,
      getRowId: state.getRowId,
      expandedRows: state.expandedTreeRows,
    });
  } else if (state.enableGrouping && state.grouping.length > 0) {
    rows = applyGrouping(
      data,
      state.columns,
      state.grouping,
      state.expandedGroups,
      state.getRowId,
    );
  } else {
    rows = data.map((row, index) => ({
      id: state.getRowId(row, index),
      type: 'data' as const,
      original: row,
      depth: 0,
    }));
  }

  const rowMap = buildRowMap(rows);

  if (!state.manualPagination) {
    const paginated = applyPagination(rows, state.pagination);
    return {
      rows: paginated.rows,
      flatData: data,
      rowMap,
      pageCount: paginated.pageCount,
      rowCount: paginated.rowCount,
    };
  }

  return {
    rows,
    flatData: data,
    rowMap,
    pageCount: state.pageCount ?? 1,
    rowCount: data.length,
  };
}

export function createGridPipeline<T>(): (state: GridState<T>) => ProcessedGridResult<T> {
  let prevData: T[] | undefined;
  let prevColumns: GridState<T>['columns'] | undefined;
  let prevFilters: GridState<T>['columnFilters'] | undefined;
  let prevGlobalFilter: string | undefined;
  let prevManualFiltering: boolean | undefined;
  let cachedFiltered: T[] = [];

  let prevSorting: GridState<T>['sorting'] | undefined;
  let prevManualSorting: boolean | undefined;
  let prevFilteredForSort: T[] | undefined;
  let prevColsForSort: GridState<T>['columns'] | undefined;
  let cachedSorted: T[] = [];

  let prevSortedForRows: T[] | undefined;
  let prevColsForRows: GridState<T>['columns'] | undefined;
  let prevEnableTree: boolean | undefined;
  let prevGetSubRows: GridState<T>['getSubRows'] | undefined;
  let prevExpandedTree: GridState<T>['expandedTreeRows'] | undefined;
  let prevEnableGrouping: boolean | undefined;
  let prevGrouping: GridState<T>['grouping'] | undefined;
  let prevExpandedGroups: GridState<T>['expandedGroups'] | undefined;
  let prevGetRowId: GridState<T>['getRowId'] | undefined;
  let cachedRows: RowModel<T>[] = [];
  let cachedRowMap = new Map<string, T>();

  let prevRowsForPage: RowModel<T>[] | undefined;
  let prevPagination: GridState<T>['pagination'] | undefined;
  let prevManualPagination: boolean | undefined;
  let prevPageCount: number | undefined;
  let cachedResult: ProcessedGridResult<T> | undefined;

  return (state: GridState<T>): ProcessedGridResult<T> => {
    const filterChanged =
      state.data !== prevData ||
      state.columns !== prevColumns ||
      state.columnFilters !== prevFilters ||
      state.globalFilter !== prevGlobalFilter ||
      state.manualFiltering !== prevManualFiltering;

    if (filterChanged) {
      prevData = state.data;
      prevColumns = state.columns;
      prevFilters = state.columnFilters;
      prevGlobalFilter = state.globalFilter;
      prevManualFiltering = state.manualFiltering;
      cachedFiltered = state.manualFiltering
        ? state.data
        : applyFilters(state.data, state.columns, state.columnFilters, state.globalFilter);
    }

    const sortChanged =
      cachedFiltered !== prevFilteredForSort ||
      state.columns !== prevColsForSort ||
      state.sorting !== prevSorting ||
      state.manualSorting !== prevManualSorting;

    if (sortChanged) {
      prevFilteredForSort = cachedFiltered;
      prevColsForSort = state.columns;
      prevSorting = state.sorting;
      prevManualSorting = state.manualSorting;
      cachedSorted = state.manualSorting
        ? cachedFiltered
        : applySorting(cachedFiltered, state.columns, state.sorting);
    }

    const rowModelChanged =
      cachedSorted !== prevSortedForRows ||
      state.columns !== prevColsForRows ||
      state.enableTreeData !== prevEnableTree ||
      state.getSubRows !== prevGetSubRows ||
      state.expandedTreeRows !== prevExpandedTree ||
      state.enableGrouping !== prevEnableGrouping ||
      state.grouping !== prevGrouping ||
      state.expandedGroups !== prevExpandedGroups ||
      state.getRowId !== prevGetRowId;

    if (rowModelChanged) {
      prevSortedForRows = cachedSorted;
      prevColsForRows = state.columns;
      prevEnableTree = state.enableTreeData;
      prevGetSubRows = state.getSubRows;
      prevExpandedTree = state.expandedTreeRows;
      prevEnableGrouping = state.enableGrouping;
      prevGrouping = state.grouping;
      prevExpandedGroups = state.expandedGroups;
      prevGetRowId = state.getRowId;

      if (state.enableTreeData && state.getSubRows) {
        cachedRows = flattenTreeData(cachedSorted, {
          getSubRows: state.getSubRows,
          getRowId: state.getRowId,
          expandedRows: state.expandedTreeRows,
        });
      } else if (state.enableGrouping && state.grouping.length > 0) {
        cachedRows = applyGrouping(
          cachedSorted,
          state.columns,
          state.grouping,
          state.expandedGroups,
          state.getRowId,
        );
      } else {
        cachedRows = cachedSorted.map((row, index) => ({
          id: state.getRowId(row, index),
          type: 'data' as const,
          original: row,
          depth: 0,
        }));
      }

      cachedRowMap = buildRowMap(cachedRows);
    }

    const pageChanged =
      !cachedResult ||
      cachedRows !== prevRowsForPage ||
      state.pagination !== prevPagination ||
      state.manualPagination !== prevManualPagination ||
      state.pageCount !== prevPageCount;

    if (pageChanged) {
      prevRowsForPage = cachedRows;
      prevPagination = state.pagination;
      prevManualPagination = state.manualPagination;
      prevPageCount = state.pageCount;

      if (!state.manualPagination) {
        const paginated = applyPagination(cachedRows, state.pagination);
        cachedResult = {
          rows: paginated.rows,
          flatData: cachedSorted,
          rowMap: cachedRowMap,
          pageCount: paginated.pageCount,
          rowCount: paginated.rowCount,
        };
      } else {
        cachedResult = {
          rows: cachedRows,
          flatData: cachedSorted,
          rowMap: cachedRowMap,
          pageCount: state.pageCount ?? 1,
          rowCount: cachedSorted.length,
        };
      }
    }

    return cachedResult!;
  };
}

export function getVisibleRows<T>(state: GridState<T>): RowModel<T>[] {
  return processGridData(state).rows;
}

export function getOrderedColumns<T>(state: GridState<T>) {
  const columnMap = new Map(state.columns.map((c) => [c.id, c]));
  const order =
    state.columnOrder.length > 0
      ? state.columnOrder
      : state.columns.map((c) => c.id);

  const ordered = order
    .map((id) => columnMap.get(id))
    .filter((c): c is NonNullable<typeof c> => c != null);

  const leftPinned = state.columnPinning.left
    .map((id) => columnMap.get(id))
    .filter((c): c is NonNullable<typeof c> => c != null);

  const rightPinned = state.columnPinning.right
    .map((id) => columnMap.get(id))
    .filter((c): c is NonNullable<typeof c> => c != null);

  const center = ordered.filter(
    (c) =>
      !state.columnPinning.left.includes(c.id) &&
      !state.columnPinning.right.includes(c.id),
  );

  return { left: leftPinned, center, right: rightPinned, all: [...leftPinned, ...center, ...rightPinned] };
}

export function getSelectedRows<T>(state: GridState<T>): T[] {
  const selectedIds = new Set(
    Object.entries(state.rowSelection)
      .filter(([, v]) => v)
      .map(([id]) => id),
  );

  return state.data.filter((row, index) => selectedIds.has(state.getRowId(row, index)));
}

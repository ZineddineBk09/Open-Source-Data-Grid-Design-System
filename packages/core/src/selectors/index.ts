import type { GridState, RowModel } from '../types';
import { applyFilters, filterTreeData } from '../pipeline/filter';
import { applyGrouping, computeAggregations } from '../pipeline/group';
import { applyPagination } from '../pipeline/paginate';
import { applySorting, sortTreeData } from '../pipeline/sort';
import { flattenTreeData } from '../pipeline/tree';

export interface ProcessedGridResult<T> {
  rows: RowModel<T>[];
  flatData: T[];
  rowMap: Map<string, T>;
  summary: Record<string, unknown>;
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
  let treeSubRows = state.getSubRows;

  if (state.enableTreeData && treeSubRows) {
    if (!state.manualFiltering) {
      const filteredTree = filterTreeData(
        data,
        state.columns,
        state.columnFilters,
        state.globalFilter,
        treeSubRows,
      );
      data = filteredTree.roots;
      treeSubRows = filteredTree.getSubRows;
    }
    if (!state.manualSorting) {
      const sortedTree = sortTreeData(data, state.columns, state.sorting, treeSubRows);
      data = sortedTree.roots;
      treeSubRows = sortedTree.getSubRows;
    }
  } else {
    if (!state.manualFiltering) {
      data = applyFilters(data, state.columns, state.columnFilters, state.globalFilter);
    }
    if (!state.manualSorting) {
      data = applySorting(data, state.columns, state.sorting);
    }
  }

  let rows: RowModel<T>[];

  if (state.enableTreeData && treeSubRows) {
    rows = flattenTreeData(data, {
      getSubRows: treeSubRows,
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
  const summary = computeAggregations(data, state.columns);

  if (!state.manualPagination) {
    const paginated = applyPagination(rows, state.pagination);
    return {
      rows: paginated.rows,
      flatData: data,
      rowMap,
      summary,
      pageCount: paginated.pageCount,
      rowCount: paginated.rowCount,
    };
  }

  return {
    rows,
    flatData: data,
    rowMap,
    summary,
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
  let prevColsForSummary: GridState<T>['columns'] | undefined;
  let cachedSummary: Record<string, unknown> = {};
  let cachedResult: ProcessedGridResult<T> | undefined;

  let prevTreeSubRows: GridState<T>['getSubRows'] | undefined;
  let cachedTreeSubRows: GridState<T>['getSubRows'] | undefined;
  let prevTreeSubRowsForSort: GridState<T>['getSubRows'] | undefined;
  let cachedSortedTreeSubRows: GridState<T>['getSubRows'] | undefined;

  return (state: GridState<T>): ProcessedGridResult<T> => {
    const isTree = !!(state.enableTreeData && state.getSubRows);
    const filterChanged =
      state.data !== prevData ||
      state.columns !== prevColumns ||
      state.columnFilters !== prevFilters ||
      state.globalFilter !== prevGlobalFilter ||
      state.manualFiltering !== prevManualFiltering ||
      state.enableTreeData !== prevEnableTree ||
      state.getSubRows !== prevTreeSubRows;

    if (filterChanged) {
      prevData = state.data;
      prevColumns = state.columns;
      prevFilters = state.columnFilters;
      prevGlobalFilter = state.globalFilter;
      prevManualFiltering = state.manualFiltering;
      prevTreeSubRows = state.getSubRows;
      if (state.manualFiltering) {
        cachedFiltered = state.data;
        cachedTreeSubRows = state.getSubRows;
      } else if (isTree && state.getSubRows) {
        const filteredTree = filterTreeData(
          state.data,
          state.columns,
          state.columnFilters,
          state.globalFilter,
          state.getSubRows,
        );
        cachedFiltered = filteredTree.roots;
        cachedTreeSubRows = filteredTree.getSubRows;
      } else {
        cachedFiltered = applyFilters(
          state.data,
          state.columns,
          state.columnFilters,
          state.globalFilter,
        );
        cachedTreeSubRows = state.getSubRows;
      }
    }

    const sortChanged =
      cachedFiltered !== prevFilteredForSort ||
      cachedTreeSubRows !== prevTreeSubRowsForSort ||
      state.columns !== prevColsForSort ||
      state.sorting !== prevSorting ||
      state.manualSorting !== prevManualSorting;

    if (sortChanged) {
      prevFilteredForSort = cachedFiltered;
      prevTreeSubRowsForSort = cachedTreeSubRows;
      prevColsForSort = state.columns;
      prevSorting = state.sorting;
      prevManualSorting = state.manualSorting;
      if (state.manualSorting) {
        cachedSorted = cachedFiltered;
        cachedSortedTreeSubRows = cachedTreeSubRows;
      } else if (isTree && cachedTreeSubRows) {
        const sortedTree = sortTreeData(
          cachedFiltered,
          state.columns,
          state.sorting,
          cachedTreeSubRows,
        );
        cachedSorted = sortedTree.roots;
        cachedSortedTreeSubRows = sortedTree.getSubRows;
      } else {
        cachedSorted = applySorting(cachedFiltered, state.columns, state.sorting);
        cachedSortedTreeSubRows = cachedTreeSubRows;
      }
    }

    const rowModelChanged =
      cachedSorted !== prevSortedForRows ||
      cachedSortedTreeSubRows !== prevGetSubRows ||
      state.columns !== prevColsForRows ||
      state.enableTreeData !== prevEnableTree ||
      state.expandedTreeRows !== prevExpandedTree ||
      state.enableGrouping !== prevEnableGrouping ||
      state.grouping !== prevGrouping ||
      state.expandedGroups !== prevExpandedGroups ||
      state.getRowId !== prevGetRowId;

    if (rowModelChanged) {
      prevSortedForRows = cachedSorted;
      prevColsForRows = state.columns;
      prevEnableTree = state.enableTreeData;
      prevGetSubRows = cachedSortedTreeSubRows;
      prevExpandedTree = state.expandedTreeRows;
      prevEnableGrouping = state.enableGrouping;
      prevGrouping = state.grouping;
      prevExpandedGroups = state.expandedGroups;
      prevGetRowId = state.getRowId;

      if (state.enableTreeData && cachedSortedTreeSubRows) {
        cachedRows = flattenTreeData(cachedSorted, {
          getSubRows: cachedSortedTreeSubRows,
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
      state.columns !== prevColsForSummary ||
      state.pagination !== prevPagination ||
      state.manualPagination !== prevManualPagination ||
      state.pageCount !== prevPageCount;

    if (pageChanged) {
      prevRowsForPage = cachedRows;
      prevColsForSummary = state.columns;
      prevPagination = state.pagination;
      prevManualPagination = state.manualPagination;
      prevPageCount = state.pageCount;
      cachedSummary = computeAggregations(cachedSorted, state.columns);

      if (!state.manualPagination) {
        const paginated = applyPagination(cachedRows, state.pagination);
        cachedResult = {
          rows: paginated.rows,
          flatData: cachedSorted,
          rowMap: cachedRowMap,
          summary: cachedSummary,
          pageCount: paginated.pageCount,
          rowCount: paginated.rowCount,
        };
      } else {
        cachedResult = {
          rows: cachedRows,
          flatData: cachedSorted,
          rowMap: cachedRowMap,
          summary: cachedSummary,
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
  const baseOrder =
    state.columnOrder.length > 0
      ? state.columnOrder
      : state.columns.map((c) => c.id);

  const seen = new Set<string>();
  const ordered: typeof state.columns = [];
  const visibility = state.columnVisibility ?? {};
  for (const id of baseOrder) {
    const col = columnMap.get(id);
    if (col && !seen.has(id) && visibility[id] !== false) {
      seen.add(id);
      ordered.push(col);
    }
  }
  for (const col of state.columns) {
    if (!seen.has(col.id) && visibility[col.id] !== false) {
      seen.add(col.id);
      ordered.push(col);
    }
  }

  const leftSet = new Set(state.columnPinning.left);
  const rightSet = new Set(state.columnPinning.right);

  const leftPinned = ordered.filter((c) => leftSet.has(c.id));
  const rightPinned = ordered.filter((c) => rightSet.has(c.id) && !leftSet.has(c.id));
  const center = ordered.filter((c) => !leftSet.has(c.id) && !rightSet.has(c.id));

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

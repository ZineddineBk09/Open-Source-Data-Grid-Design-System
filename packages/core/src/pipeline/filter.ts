import type { ColumnDef, ColumnFilter, FilterOperator } from '../types';
import { getCellValue } from '../utils';

function matchesFilter(value: unknown, operator: FilterOperator, filterValue: unknown): boolean {
  if (filterValue === '' || filterValue == null) return true;

  switch (operator) {
    case 'equals':
      return String(value).toLowerCase() === String(filterValue).toLowerCase();
    case 'contains':
      return String(value).toLowerCase().includes(String(filterValue).toLowerCase());
    case 'gt':
    case 'lt':
    case 'gte':
    case 'lte': {
      if (value == null || value === '') return false;
      const numVal = Number(value);
      const numFilter = Number(filterValue);
      if (!Number.isFinite(numVal) || !Number.isFinite(numFilter)) return false;
      if (operator === 'gt') return numVal > numFilter;
      if (operator === 'lt') return numVal < numFilter;
      if (operator === 'gte') return numVal >= numFilter;
      return numVal <= numFilter;
    }
    case 'in': {
      const values = Array.isArray(filterValue) ? filterValue : String(filterValue).split(',');
      return values.map(String).includes(String(value));
    }
    default:
      return true;
  }
}

export function applyFilters<T>(
  data: T[],
  columns: ColumnDef<T>[],
  columnFilters: ColumnFilter[],
  globalFilter: string,
): T[] {
  let result = data;

  if (globalFilter.trim()) {
    const query = globalFilter.toLowerCase();
    result = result.filter((row) =>
      columns.some((col) => {
        const value = getCellValue(row, col);
        return value != null && String(value).toLowerCase().includes(query);
      }),
    );
  }

  if (columnFilters.length === 0) return result;

  const columnMap = new Map(columns.map((c) => [c.id, c]));

  return result.filter((row) =>
    columnFilters.every((filter) => {
      const column = columnMap.get(filter.id);
      if (!column) return true;
      const value = getCellValue(row, column);
      return matchesFilter(value, filter.operator, filter.value);
    }),
  );
}

export { matchesFilter };

export function filterTreeData<T>(
  data: T[],
  columns: ColumnDef<T>[],
  columnFilters: ColumnFilter[],
  globalFilter: string,
  getSubRows: (row: T) => T[] | undefined,
): { roots: T[]; getSubRows: (row: T) => T[] | undefined } {
  const hasGlobal = !!globalFilter.trim();
  const hasColFilters = columnFilters.length > 0;
  if (!hasGlobal && !hasColFilters) {
    return { roots: data, getSubRows };
  }

  const childrenMap = new Map<T, T[]>();

  function filterNode(node: T): boolean {
    const rawChildren = getSubRows(node) ?? [];
    const matchedChildren: T[] = [];
    for (const child of rawChildren) {
      if (filterNode(child)) {
        matchedChildren.push(child);
      }
    }
    const selfMatches = applyFilters([node], columns, columnFilters, globalFilter).length > 0;
    if (selfMatches || matchedChildren.length > 0) {
      childrenMap.set(node, matchedChildren);
      return true;
    }
    return false;
  }

  const roots = data.filter(filterNode);
  return {
    roots,
    getSubRows: (row: T) => childrenMap.get(row),
  };
}

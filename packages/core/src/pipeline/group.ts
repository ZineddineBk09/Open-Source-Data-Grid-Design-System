import type { ColumnDef, RowModel } from '../types';
import { getCellValue } from '../utils';

export function buildGroupKey(values: unknown[]): string {
  return JSON.stringify(
    values.map((v) => (v === undefined ? '__osdg_undefined__' : v)),
  );
}

export function computeAggregation<T>(rows: T[], column: ColumnDef<T>): unknown {
  if (!column.aggregate) return undefined;
  const values = rows.map((r) => getCellValue(r, column));
  if (typeof column.aggregate === 'function') {
    return column.aggregate(values, rows);
  }

  if (column.aggregate === 'count') {
    return values.filter((v) => v != null && v !== '').length;
  }

  const nums = values
    .map((v) => (typeof v === 'number' ? v : Number(v)))
    .filter((n) => Number.isFinite(n));
  if (nums.length === 0) return null;

  switch (column.aggregate) {
    case 'sum':
      return nums.reduce((acc, n) => acc + n, 0);
    case 'avg':
      return nums.reduce((acc, n) => acc + n, 0) / nums.length;
    case 'min':
      return Math.min(...nums);
    case 'max':
      return Math.max(...nums);
  }
}

export function computeAggregations<T>(
  rows: T[],
  columns: ColumnDef<T>[],
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const col of columns) {
    if (col.aggregate) {
      result[col.id] = computeAggregation(rows, col);
    }
  }
  return result;
}

function getBucketKey(value: unknown): string {
  if (value === undefined) return '__osdg_undefined__';
  if (value === null) return '__osdg_null__';
  return `${typeof value}:${JSON.stringify(value)}`;
}

export function applyGrouping<T>(
  data: T[],
  columns: ColumnDef<T>[],
  grouping: string[],
  expandedGroups: Record<string, boolean>,
  getRowId: (row: T, index: number) => string,
): RowModel<T>[] {
  if (grouping.length === 0) {
    return data.map((row, index) => ({
      id: getRowId(row, index),
      type: 'data' as const,
      original: row,
      depth: 0,
    }));
  }

  const columnMap = new Map(columns.map((c) => [c.id, c]));
  const globalIndexMap = new Map<T, number>();
  data.forEach((row, idx) => {
    if (!globalIndexMap.has(row)) globalIndexMap.set(row, idx);
  });

  function groupRows(rows: T[], level: number, parentKey: string): RowModel<T>[] {
    if (level >= grouping.length) {
      return rows.map((row, index) => ({
        id: getRowId(row, globalIndexMap.get(row) ?? index),
        type: 'data' as const,
        original: row,
        depth: level,
      }));
    }

    const groupColumnId = grouping[level];
    const column = columnMap.get(groupColumnId);
    if (!column) {
      return rows.map((row, index) => ({
        id: getRowId(row, globalIndexMap.get(row) ?? index),
        type: 'data' as const,
        original: row,
        depth: level,
      }));
    }

    const groups = new Map<string, { value: unknown; rows: T[] }>();

    for (const row of rows) {
      const value = getCellValue(row, column);
      const bucketKey = getBucketKey(value);
      let entry = groups.get(bucketKey);
      if (!entry) {
        entry = { value, rows: [] };
        groups.set(bucketKey, entry);
      }
      entry.rows.push(row);
    }

    const result: RowModel<T>[] = [];

    for (const [, { value: groupValue, rows: groupRows_ }] of groups) {
      const groupKey = buildGroupKey([parentKey, groupColumnId, groupValue]);
      const isExpanded = expandedGroups[groupKey] !== false;

      result.push({
        id: groupKey,
        type: 'group',
        original: null,
        depth: level,
        groupValue,
        groupColumnId,
        groupCount: groupRows_.length,
        aggregations: computeAggregations(groupRows_, columns),
        isExpanded,
      });

      if (isExpanded) {
        result.push(...groupRows(groupRows_, level + 1, groupKey));
      }
    }

    return result;
  }

  return groupRows(data, 0, 'root');
}

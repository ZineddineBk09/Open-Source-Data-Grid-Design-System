import type { ColumnDef } from '../types';

export function getCellValue<T>(row: T, column: ColumnDef<T>): unknown {
  if (column.accessorFn) {
    return column.accessorFn(row);
  }
  if (column.accessorKey) {
    return row[column.accessorKey];
  }
  return undefined;
}

export function getColumnSize<T>(column: ColumnDef<T>, sizing: Record<string, number>): number {
  return sizing[column.id] ?? column.size ?? 150;
}

export function compareValues(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;

  if (typeof a === 'number' && typeof b === 'number') {
    return a - b;
  }

  if (a instanceof Date && b instanceof Date) {
    return a.getTime() - b.getTime();
  }

  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

const CSV_FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export interface EscapeCsvOptions {
  sanitizeFormula?: boolean;
  delimiter?: string;
}

export function escapeCsvValue(value: unknown, options: EscapeCsvOptions = {}): string {
  if (value == null) return '';
  const { sanitizeFormula = true, delimiter = ',' } = options;
  let str = String(value);

  if (sanitizeFormula && typeof value !== 'number' && CSV_FORMULA_PREFIX_RE.test(str)) {
    str = `'${str}`;
  }

  if (
    str.includes(delimiter) ||
    str.includes('"') ||
    str.includes('\n') ||
    str.includes('\r')
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateId(): string {
  return Math.random().toString(36).slice(2, 11);
}

/** True when keyboard events should go to the native control, not the grid. */
export function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

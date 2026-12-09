import type { CellContext, ColumnDef } from '../types';

export function isCellEditable<T>(row: T, column: ColumnDef<T>, rowIndex = 0): boolean {
  if (column.enableEditing === false) return false;
  if (column.isCellEditable) {
    const value = getCellValue(row, column);
    const ctx: CellContext<T> = {
      row,
      rowIndex,
      columnId: column.id,
      value,
      getValue: () => value,
    };
    return column.isCellEditable(ctx);
  }
  return true;
}

export function getCellValue<T>(row: T, column: ColumnDef<T>): unknown {
  if (column.accessorFn) {
    return column.accessorFn(row);
  }
  if (column.accessorKey) {
    return row[column.accessorKey];
  }
  return undefined;
}

export function safeGetCellValue<T>(
  row: T,
  column: ColumnDef<T>,
  onError?: (error: unknown, context?: string) => void,
): unknown {
  try {
    return getCellValue(row, column);
  } catch (err) {
    onError?.(err, `accessor:${column.id}`);
    return undefined;
  }
}

export function getColumnSize<T>(column: ColumnDef<T>, sizing: Record<string, number>): number {
  return sizing[column.id] ?? column.size ?? 150;
}

const DEFAULT_COLLATOR = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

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

  return DEFAULT_COLLATOR.compare(String(a), String(b));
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

export function coerceCellValue<T>(
  rawValue: unknown,
  column: ColumnDef<T>,
  row: T,
  previousValue?: unknown,
): unknown {
  if (column.parseValue) {
    return column.parseValue(rawValue, row);
  }

  const targetType =
    column.dataType ??
    (typeof previousValue === 'number'
      ? 'number'
      : typeof previousValue === 'boolean'
        ? 'boolean'
        : undefined);

  if (targetType === 'number') {
    if (rawValue === '' || rawValue == null) return null;
    const parsed = Number(rawValue);
    return Number.isFinite(parsed) ? parsed : previousValue;
  }

  if (targetType === 'boolean') {
    if (typeof rawValue === 'boolean') return rawValue;
    const s = String(rawValue).trim().toLowerCase();
    if (s === 'true' || s === '1' || s === 'yes') return true;
    if (s === 'false' || s === '0' || s === 'no') return false;
    return previousValue;
  }

  return rawValue;
}

/** True when keyboard events should go to the native control, not the grid. */
export function isEditableElement(target: EventTarget | null): boolean {
  if (typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable;
}

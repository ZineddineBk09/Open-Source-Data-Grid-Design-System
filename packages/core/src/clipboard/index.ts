import type { ColumnDef, FocusedCell, RowModel } from '../types';
import { coerceCellValue, getCellValue, isCellEditable } from '../utils';

export interface CellRange {
  start: FocusedCell;
  end: FocusedCell;
}

export function normalizeCellRange(range: CellRange): {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
} {
  return {
    minRow: Math.min(range.start.rowIndex, range.end.rowIndex),
    maxRow: Math.max(range.start.rowIndex, range.end.rowIndex),
    minCol: Math.min(range.start.columnIndex, range.end.columnIndex),
    maxCol: Math.max(range.start.columnIndex, range.end.columnIndex),
  };
}

export function isCellInRange(
  rowIndex: number,
  columnIndex: number,
  range: CellRange | null,
): boolean {
  if (!range) return false;
  const { minRow, maxRow, minCol, maxCol } = normalizeCellRange(range);
  return (
    rowIndex >= minRow &&
    rowIndex <= maxRow &&
    columnIndex >= minCol &&
    columnIndex <= maxCol
  );
}

export function serializeRangeToTsv<T>(
  rows: RowModel<T>[],
  columns: ColumnDef<T>[],
  range: CellRange,
): string {
  const { minRow, maxRow, minCol, maxCol } = normalizeCellRange(range);
  const lines: string[] = [];

  for (let r = Math.max(0, minRow); r <= Math.min(rows.length - 1, maxRow); r++) {
    const rowModel = rows[r];
    if (!rowModel || rowModel.original == null) continue;
    const cells: string[] = [];
    for (let c = Math.max(0, minCol); c <= Math.min(columns.length - 1, maxCol); c++) {
      const val = getCellValue(rowModel.original, columns[c]);
      const str = val == null ? '' : String(val).replace(/[\t\r\n]+/g, ' ');
      cells.push(str);
    }
    lines.push(cells.join('\t'));
  }

  return lines.join('\n');
}

export function parseTsvClipboard(text: string): string[][] {
  if (!text) return [];
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.endsWith('\n') ? normalized.slice(0, -1).split('\n') : normalized.split('\n');
  return lines.map((line) => line.split('\t'));
}

export interface PasteEditItem {
  rowId: string;
  columnId: string;
  previousValue: unknown;
  nextValue: unknown;
  error?: string;
}

export function buildPasteEdits<T>(params: {
  rows: RowModel<T>[];
  columns: ColumnDef<T>[];
  anchor: FocusedCell;
  matrix: string[][];
}): PasteEditItem[] {
  const { rows, columns, anchor, matrix } = params;
  const edits: PasteEditItem[] = [];

  for (let rOffset = 0; rOffset < matrix.length; rOffset++) {
    const targetRowIdx = anchor.rowIndex + rOffset;
    const rowModel = rows[targetRowIdx];
    if (!rowModel || rowModel.original == null) continue;

    const rowValues = matrix[rOffset];
    for (let cOffset = 0; cOffset < rowValues.length; cOffset++) {
      const targetColIdx = anchor.columnIndex + cOffset;
      const column = columns[targetColIdx];
      if (!column || !isCellEditable(rowModel.original, column, targetRowIdx)) continue;

      const previousValue = getCellValue(rowModel.original, column);
      const nextValue = coerceCellValue(rowValues[cOffset], column, rowModel.original, previousValue);
      const error = column.validate ? column.validate(nextValue, rowModel.original) ?? undefined : undefined;

      edits.push({
        rowId: rowModel.id,
        columnId: column.id,
        previousValue,
        nextValue,
        error,
      });
    }
  }

  return edits;
}

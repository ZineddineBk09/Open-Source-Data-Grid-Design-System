import type { ColumnDef } from '../types';
import { escapeCsvValue, getCellValue } from '../utils';

export interface CsvExportOptions {
  sanitizeFormula?: boolean;
  includeBom?: boolean;
  delimiter?: string;
}

export interface DownloadCsvOptions {
  includeBom?: boolean;
}

export function exportToCsv<T>(
  rows: T[],
  columns: ColumnDef<T>[],
  options: CsvExportOptions = {},
): string {
  const { sanitizeFormula = true, includeBom = false, delimiter = ',' } = options;
  const exportColumns = columns.filter((c) => c.id !== '__selection__' && c.enableExport !== false);

  const header = exportColumns
    .map((c) => escapeCsvValue(c.header, { sanitizeFormula, delimiter }))
    .join(delimiter);
  const body = rows
    .map((row) =>
      exportColumns
        .map((col) => escapeCsvValue(getCellValue(row, col), { sanitizeFormula, delimiter }))
        .join(delimiter),
    )
    .join('\n');

  const csv = `${header}\n${body}`;
  return includeBom ? `\uFEFF${csv}` : csv;
}

export function downloadCsv(
  content: string,
  filename = 'export.csv',
  options: DownloadCsvOptions = {},
): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const { includeBom = true } = options;
  const payload = includeBom && !content.startsWith('\uFEFF') ? `\uFEFF${content}` : content;
  const blob = new Blob([payload], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

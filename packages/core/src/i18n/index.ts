export interface GridLabels {
  searchPlaceholder: string;
  undo: string;
  redo: string;
  columns: string;
  resetColumns: string;
  exportCsv: string;
  clearFilters: string;
  loading: string;
  noRows: string;
  noMatchingRows: string;
  rowsPerPage: string;
  pageOf: string;
  firstPage: string;
  previousPage: string;
  nextPage: string;
  lastPage: string;
  selectAllRows: string;
  densityCompact: string;
  densityDefault: string;
  densityComfortable: string;
  allOption: string;
  retry: string;
  save: string;
  discard: string;
}

export const defaultGridLabels: GridLabels = {
  searchPlaceholder: 'Search all columns...',
  undo: '↶ Undo',
  redo: '↷ Redo',
  columns: 'Columns',
  resetColumns: 'Reset columns',
  exportCsv: 'Export CSV',
  clearFilters: 'Clear filters',
  loading: 'Loading...',
  noRows: 'No rows to display',
  noMatchingRows: 'No matching rows found',
  rowsPerPage: 'Rows per page:',
  pageOf: 'Page {page} of {total}',
  firstPage: 'First page',
  previousPage: 'Previous page',
  nextPage: 'Next page',
  lastPage: 'Last page',
  selectAllRows: 'Select all rows',
  densityCompact: 'Compact',
  densityDefault: 'Default',
  densityComfortable: 'Comfortable',
  allOption: 'All',
  retry: 'Retry',
  save: 'Save',
  discard: 'Discard',
};

export function resolveGridLabels(labels?: Partial<GridLabels>): GridLabels {
  if (!labels) return defaultGridLabels;
  return { ...defaultGridLabels, ...labels };
}

import { describe, it, expect } from 'vitest';
import { applyFilters, matchesFilter } from '../pipeline/filter';
import { applySorting } from '../pipeline/sort';
import { applyGrouping, buildGroupKey } from '../pipeline/group';
import { applyPagination, toggleSelectionRange } from '../pipeline/paginate';
import { flattenTreeData } from '../pipeline/tree';
import { getVirtualRange, getVirtualItems, MAX_VIRTUAL_SCROLL_HEIGHT } from '../virtual';
import { exportToCsv, exportToJson } from '../export/csv';
import { createEditHistory, pushEdit, undoEdit, redoEdit } from '../history/editHistory';
import { getKeyboardCommand, moveFocus } from '../keyboard';
import { compareValues, isEditableElement } from '../utils';
import {
  createGridStore,
  createGridPipeline,
  processGridData,
  getOrderedColumns,
  getSelectedRows,
  serializeRangeToTsv,
  parseTsvClipboard,
  buildPasteEdits,
} from '../index';
import type { ColumnDef } from '../types';

interface Employee {
  id: string;
  name: string;
  department: string;
  salary: number;
  status: string;
}

const columns: ColumnDef<Employee>[] = [
  { id: 'name', accessorKey: 'name', header: 'Name', enableSorting: true },
  { id: 'department', accessorKey: 'department', header: 'Department', enableGrouping: true },
  { id: 'salary', accessorKey: 'salary', header: 'Salary', enableSorting: true },
  { id: 'status', accessorKey: 'status', header: 'Status' },
];

const data: Employee[] = [
  { id: '1', name: 'Alice', department: 'Engineering', salary: 120000, status: 'Active' },
  { id: '2', name: 'Bob', department: 'Sales', salary: 80000, status: 'Active' },
  { id: '3', name: 'Charlie', department: 'Engineering', salary: 110000, status: 'Inactive' },
  { id: '4', name: 'Diana', department: 'Sales', salary: 95000, status: 'Active' },
  { id: '5', name: 'Eve', department: 'Marketing', salary: 75000, status: 'Active' },
];

describe('applyFilters', () => {
  it('filters by global search', () => {
    const result = applyFilters(data, columns, [], 'alice');
    expect(result).toHaveLength(1);
    expect(result[0].name).toBe('Alice');
  });

  it('filters by column filter contains', () => {
    const result = applyFilters(data, columns, [
      { id: 'department', operator: 'contains', value: 'Eng' },
    ], '');
    expect(result).toHaveLength(2);
  });

  it('filters by numeric gt', () => {
    const result = applyFilters(data, columns, [
      { id: 'salary', operator: 'gt', value: 90000 },
    ], '');
    expect(result).toHaveLength(3);
  });

  it('ignores null/undefined/non-numeric values in numeric comparisons', () => {
    const sparse = [
      { id: '1', name: 'A', department: 'Eng', salary: null as unknown as number, status: 'Active' },
      { id: '2', name: 'B', department: 'Eng', salary: 50, status: 'Active' },
    ];
    expect(applyFilters(sparse, columns, [{ id: 'salary', operator: 'lt', value: 100 }], '')).toHaveLength(1);
    expect(applyFilters(sparse, columns, [{ id: 'salary', operator: 'gt', value: 'not-a-number' }], '')).toHaveLength(0);
  });
});

describe('applySorting', () => {
  it('sorts ascending by salary', () => {
    const result = applySorting(data, columns, [{ id: 'salary', desc: false }]);
    expect(result[0].salary).toBe(75000);
    expect(result[4].salary).toBe(120000);
  });

  it('sorts descending by name', () => {
    const result = applySorting(data, columns, [{ id: 'name', desc: true }]);
    expect(result[0].name).toBe('Eve');
  });
});

describe('applyGrouping', () => {
  it('groups by department', () => {
    const rows = applyGrouping(data, columns, ['department'], {}, (r) => r.id);
    const groupRows = rows.filter((r) => r.type === 'group');
    expect(groupRows).toHaveLength(3);
  });

  it('collapses groups when not expanded', () => {
    const rows = applyGrouping(
      data,
      columns,
      ['department'],
      { [buildGroupKey(['root', 'department', 'Engineering'])]: false },
      (r) => r.id,
    );
    const dataRows = rows.filter((r) => r.type === 'data');
    expect(dataRows).toHaveLength(3);
    expect(dataRows.every((r) => r.original?.department !== 'Engineering')).toBe(true);
  });

  it('distinguishes null, undefined, empty string, and delimiter characters in group keys', () => {
    const tricky = [
      { id: '1', name: 'A', department: 'A::B', salary: 1, status: 'Active' },
      { id: '2', name: 'B', department: '', salary: 2, status: 'Active' },
      { id: '3', name: 'C', department: null as unknown as string, salary: 3, status: 'Active' },
      { id: '4', name: 'D', department: undefined as unknown as string, salary: 4, status: 'Active' },
    ];
    const rows = applyGrouping(tricky, columns, ['department'], {}, (r) => r.id);
    expect(rows.filter((r) => r.type === 'group')).toHaveLength(4);
  });
});

describe('applyPagination', () => {
  it('paginates rows', () => {
    const rows = data.map((r) => ({
      id: r.id,
      type: 'data' as const,
      original: r,
      depth: 0,
    }));
    const result = applyPagination(rows, { pageIndex: 0, pageSize: 2 });
    expect(result.rows).toHaveLength(2);
    expect(result.pageCount).toBe(3);
  });

  it('guards pageSize <= 0 and clamps out-of-bounds pageIndex', () => {
    const rows = data.map((r) => ({
      id: r.id,
      type: 'data' as const,
      original: r,
      depth: 0,
    }));
    const zeroSize = applyPagination(rows, { pageIndex: 0, pageSize: 0 });
    expect(zeroSize.pageCount).toBe(5);
    expect(zeroSize.rows).toHaveLength(1);

    const outOfBounds = applyPagination(rows, { pageIndex: 99, pageSize: 2 });
    expect(outOfBounds.pageIndex).toBe(2);
    expect(outOfBounds.rows).toHaveLength(1);
  });
});

describe('virtual scrolling', () => {
  it('computes virtual range', () => {
    const range = getVirtualRange(200, 400, 100, 40, 3);
    expect(range.startIndex).toBeGreaterThanOrEqual(0);
    expect(range.endIndex).toBeLessThan(100);
    expect(range.totalSize).toBe(4000);
  });

  it('returns virtual items', () => {
    const items = getVirtualItems(0, 400, 50, 40);
    expect(items.length).toBeGreaterThan(0);
    expect(items[0].index).toBe(0);
  });

  it('returns empty items and -1 endIndex when itemCount is 0 or itemSize <= 0', () => {
    const range = getVirtualRange(0, 400, 0, 40);
    expect(range).toEqual({ startIndex: 0, endIndex: -1, totalSize: 0, offsetY: 0 });
    expect(getVirtualItems(0, 400, 0, 40)).toEqual([]);
    expect(getVirtualItems(0, 400, 10, 0)).toEqual([]);
  });

  it('scales virtual coordinates when total height exceeds MAX_VIRTUAL_SCROLL_HEIGHT (1M rows)', () => {
    const count = 1_000_000;
    const size = 48;
    const midRange = getVirtualRange(MAX_VIRTUAL_SCROLL_HEIGHT / 2, 480, count, size, 2);
    expect(midRange.totalSize).toBe(MAX_VIRTUAL_SCROLL_HEIGHT);
    expect(midRange.startIndex).toBeGreaterThan(490_000);
    expect(midRange.endIndex).toBeLessThan(510_000);

    const endItems = getVirtualItems(MAX_VIRTUAL_SCROLL_HEIGHT - 480, 480, count, size, 2);
    expect(endItems.length).toBeGreaterThan(0);
    expect(endItems.at(-1)!.index).toBe(count - 1);
  });
});

describe('exportToCsv', () => {
  it('exports data to CSV format', () => {
    const csv = exportToCsv(data, columns);
    expect(csv).toContain('Name,Department,Salary,Status');
    expect(csv).toContain('Alice,Engineering,120000,Active');
  });

  it('neutralizes formula injection payloads and quotes CR characters', () => {
    const malicious = [
      { id: '1', name: '=CMD|"/C calc"!A0', department: '+SUM(1,2)', salary: -500, status: '@evil\rline' },
      { id: '2', name: '-1+1', department: '\tTab', salary: 100, status: '\rCR' },
    ];
    const csv = exportToCsv(malicious, columns);
    expect(csv).toContain(`"'=CMD|""/C calc""!A0"`);
    expect(csv).toContain(`"'+SUM(1,2)"`);
    expect(csv).toContain('-500');
    expect(csv).toContain(`"'@evil\rline"`);
    expect(csv).toContain(`'-1+1`);
    expect(csv).toContain(`'\tTab`);
    expect(csv).toContain(`"'\rCR"`);
  });

  it('supports sanitizeFormula opt-out and UTF-8 BOM', () => {
    const rows = [{ id: '1', name: '=1+1', department: 'Eng', salary: 1, status: 'Active' }];
    const csv = exportToCsv(rows, columns, { sanitizeFormula: false, includeBom: true });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('=1+1,Eng,1,Active');
  });

  it('omits columns with enableExport: false from CSV export', () => {
    const restrictedCols = [
      ...columns.slice(0, 2),
      { ...columns[2], enableExport: false },
      columns[3],
    ];
    const csv = exportToCsv(data.slice(0, 1), restrictedCols);
    expect(csv).not.toContain('Salary');
    expect(csv).not.toContain('120000');
    expect(csv).toContain('Name,Department,Status');
  });

  it('supports formatCsvCell and exportToJson', () => {
    const formattedCols = columns.map((c) =>
      c.id === 'salary'
        ? { ...c, formatCsvCell: ({ value }: { value: unknown }) => `$${value}` }
        : c,
    );
    const csv = exportToCsv(data.slice(0, 1), formattedCols);
    expect(csv).toContain('$120000');
    const json = JSON.parse(exportToJson(data.slice(0, 1), formattedCols));
    expect(json[0].salary).toBe('$120000');
  });
});

describe('createGridStore', () => {
  it('creates store and processes data', () => {
    const store = createGridStore({ data, columns, getRowId: (r) => r.id });
    const state = store.getState();
    const result = processGridData(state);
    expect(result.rows.length).toBeGreaterThan(0);
  });

  it('toggles sorting', () => {
    const store = createGridStore({ data, columns, getRowId: (r) => r.id });
    store.getState().toggleSorting('salary');
    expect(store.getState().sorting).toEqual([{ id: 'salary', desc: false }]);
    store.getState().toggleSorting('salary');
    expect(store.getState().sorting).toEqual([{ id: 'salary', desc: true }]);
  });

  it('toggles row selection', () => {
    const store = createGridStore({
      data,
      columns,
      getRowId: (r) => r.id,
      enableRowSelection: true,
    });
    store.getState().toggleRowSelection('1');
    expect(store.getState().rowSelection['1']).toBe(true);
  });

  it('persists column filter operator before a value is entered', () => {
    const store = createGridStore({ data, columns, getRowId: (r) => r.id });
    store.getState().setColumnFilter('salary', 'lt', '');
    expect(store.getState().columnFilters).toEqual([
      { id: 'salary', operator: 'lt', value: '' },
    ]);
    // Empty value should not filter rows yet
    expect(processGridData(store.getState()).flatData).toHaveLength(data.length);
    store.getState().setColumnFilter('salary', 'lt', '90000');
    expect(processGridData(store.getState()).flatData).toHaveLength(2);
  });

  it('syncOptions preserves columnOrder and columnPinning while syncing new props', () => {
    const store = createGridStore({
      data,
      columns: [{ ...columns[0], pin: 'left' }, ...columns.slice(1)],
      getRowId: (r) => r.id,
      pageCount: 1,
    });
    store.getState().setColumnOrder(['status', 'salary', 'department', 'name']);
    store.getState().pinColumn('salary', 'right');

    const newColumns = [...columns, { id: 'extra', header: 'Extra' }];
    store.getState().syncOptions({
      columns: newColumns,
      pageCount: 5,
      manualSorting: true,
      enableRowSelection: true,
    });

    expect(store.getState().columnOrder).toEqual(['status', 'salary', 'department', 'name', 'extra']);
    expect(store.getState().columnPinning).toEqual({ left: ['name'], right: ['salary'] });
    expect(store.getState().pageCount).toBe(5);
    expect(store.getState().manualSorting).toBe(true);
    expect(store.getState().enableRowSelection).toBe(true);
  });
});

describe('editHistory', () => {
  it('supports push, maxSize bound, undo, redo, and clears future on new edit', () => {
    let h = createEditHistory();
    h = pushEdit(h, { rowId: '1', columnId: 'name', previousValue: 'A', nextValue: 'B' }, 2);
    h = pushEdit(h, { rowId: '1', columnId: 'name', previousValue: 'B', nextValue: 'C' }, 2);
    h = pushEdit(h, { rowId: '1', columnId: 'name', previousValue: 'C', nextValue: 'D' }, 2);
    expect(h.past).toHaveLength(2);
    expect(h.past[0].nextValue).toBe('C');

    const undone = undoEdit(h);
    expect(undone.action?.previousValue).toBe('C');
    expect(undone.history.future).toHaveLength(1);

    const redone = redoEdit(undone.history);
    expect(redone.action?.nextValue).toBe('D');

    const branched = pushEdit(undone.history, {
      rowId: '1',
      columnId: 'name',
      previousValue: 'C',
      nextValue: 'Z',
    });
    expect(branched.future).toHaveLength(0);
  });
});

describe('keyboard helpers', () => {
  it('maps keyboard shortcuts to commands', () => {
    expect(getKeyboardCommand('a', true, false)).toBe('selectAll');
    expect(getKeyboardCommand('Enter', false, true)).toBe('commitEdit');
    expect(getKeyboardCommand('Enter', false, false)).toBe('editCell');
    expect(getKeyboardCommand(' ', false, false)).toBe('selectRow');
    expect(getKeyboardCommand('Escape', false, false)).toBe('cancelEdit');
    expect(getKeyboardCommand('PageDown', false, false)).toBe('pageDown');
  });

  it('clamps focus movement within grid bounds', () => {
    expect(moveFocus({ rowIndex: 0, columnIndex: 0 }, 'moveUp', 5, 4)).toEqual({
      rowIndex: 0,
      columnIndex: 0,
    });
    expect(moveFocus({ rowIndex: 1, columnIndex: 2 }, 'pageDown', 5, 4)).toEqual({
      rowIndex: 4,
      columnIndex: 2,
    });
    expect(moveFocus({ rowIndex: 4, columnIndex: 3 }, 'moveRight', 5, 4)).toEqual({
      rowIndex: 4,
      columnIndex: 3,
    });
  });
});

describe('tree data, selectors, filters, and comparators', () => {
  it('flattens tree data and respects collapsed branches', () => {
    interface Node {
      id: string;
      children?: Node[];
    }
    const tree: Node[] = [
      { id: 'root', children: [{ id: 'child1', children: [{ id: 'grand1' }] }, { id: 'child2' }] },
    ];
    const expanded = flattenTreeData(tree, {
      getSubRows: (n) => n.children,
      getRowId: (n) => n.id,
      expandedRows: {},
    });
    expect(expanded.map((r) => [r.id, r.depth])).toEqual([
      ['root', 0],
      ['child1', 1],
      ['grand1', 2],
      ['child2', 1],
    ]);

    const collapsed = flattenTreeData(tree, {
      getSubRows: (n) => n.children,
      getRowId: (n) => n.id,
      expandedRows: { child1: false },
    });
    expect(collapsed.map((r) => r.id)).toEqual(['root', 'child1', 'child2']);
  });

  it('orders left, center, and right pinned columns and resolves selected rows', () => {
    const store = createGridStore({
      data,
      columns: [
        { ...columns[0], pin: 'left' },
        columns[1],
        { ...columns[2], pin: 'right' },
        columns[3],
      ],
      getRowId: (r) => r.id,
    });
    store.getState().toggleRowSelection('1');
    store.getState().toggleRowSelection('3');

    const ordered = getOrderedColumns(store.getState());
    expect(ordered.all.map((c) => c.id)).toEqual(['name', 'department', 'status', 'salary']);
    expect(getSelectedRows(store.getState()).map((r) => r.id)).toEqual(['1', '3']);
  });

  it('evaluates matchesFilter operators, compareValues, and toggleSelectionRange', () => {
    expect(matchesFilter('Active', 'equals', 'active')).toBe(true);
    expect(matchesFilter(10, 'gte', 10)).toBe(true);
    expect(matchesFilter(10, 'lte', 10)).toBe(true);
    expect(matchesFilter('Sales', 'in', ['Engineering', 'Sales'])).toBe(true);
    expect(matchesFilter('HR', 'in', 'Engineering,Sales')).toBe(false);

    expect(compareValues(null, 'a')).toBe(-1);
    expect(compareValues('a', null)).toBe(1);
    expect(compareValues(new Date('2024-01-01'), new Date('2024-02-01'))).toBeLessThan(0);

    const range = toggleSelectionRange({}, ['a', 'b', 'c', 'd'], 'c', 'a');
    expect(range).toEqual({ a: true, b: true, c: true });
    expect(toggleSelectionRange({ a: true }, ['a', 'b'], 'a', 'missing')).toEqual({ a: true });
  });

  it('createGridPipeline caches stage outputs across unrelated UI state changes', () => {
    const store = createGridStore({ data, columns, getRowId: (r) => r.id });
    const pipeline = createGridPipeline<Employee>();
    const first = pipeline(store.getState());

    store.getState().setFocusedCell({ rowIndex: 1, columnIndex: 2 });
    store.getState().toggleRowSelection('1');
    store.getState().setColumnSizing('name', 220);

    const second = pipeline(store.getState());
    expect(second).toBe(first);
    expect(second.rows).toBe(first.rows);
    expect(second.flatData).toBe(first.flatData);

    store.getState().setGlobalFilter('Alice');
    const third = pipeline(store.getState());
    expect(third).not.toBe(first);
    expect(third.flatData).toHaveLength(1);
  });

  it('filters and sorts nested tree branches recursively while preserving ancestor paths', () => {
    interface Node {
      id: string;
      name: string;
      children?: Node[];
    }
    const tree: Node[] = [
      {
        id: 'dept-1',
        name: 'Engineering',
        children: [
          { id: 'e2', name: 'Zara' },
          { id: 'e1', name: 'Alice Match' },
        ],
      },
      {
        id: 'dept-2',
        name: 'Sales',
        children: [{ id: 's1', name: 'Bob' }],
      },
    ];

    const store = createGridStore<Node>({
      data: tree,
      columns: [{ id: 'name', accessorKey: 'name', header: 'Name', enableSorting: true }],
      getRowId: (n) => n.id,
      getSubRows: (n) => n.children,
      enableTreeData: true,
      initialState: {
        globalFilter: 'Alice',
        sorting: [{ id: 'name', desc: false }],
      },
    });
    const res = processGridData(store.getState());
    expect(res.rows.map((r) => r.id)).toEqual(['dept-1', 'e1']);

    store.getState().setGlobalFilter('');
    const sortedRes = processGridData(store.getState());
    expect(sortedRes.rows.map((r) => r.id)).toEqual(['dept-1', 'e1', 'e2', 'dept-2', 's1']);
  });

  it('toggles column visibility, resets columns, and serializes/restores GridViewState', () => {
    const store = createGridStore({
      data,
      columns: [
        { ...columns[0], enableHiding: false },
        ...columns.slice(1),
      ],
      getRowId: (r) => r.id,
    });

    store.getState().toggleColumnVisibility('name'); // blocked by enableHiding: false
    store.getState().toggleColumnVisibility('salary');
    expect(getOrderedColumns(store.getState()).all.map((c) => c.id)).toEqual([
      'name',
      'department',
      'status',
    ]);

    store.getState().pinColumn('department', 'left');
    const saved = store.getState().getViewState();
    store.getState().resetColumns();
    expect(getOrderedColumns(store.getState()).all).toHaveLength(4);
    expect(store.getState().columnPinning.left).toEqual([]);

    store.getState().applyViewState(saved);
    expect(getOrderedColumns(store.getState()).left.map((c) => c.id)).toEqual(['department']);
    expect(getOrderedColumns(store.getState()).all.map((c) => c.id)).toEqual([
      'department',
      'name',
      'status',
    ]);
  });

  it('supports batchEditMode staging, commitAllEdits, and discardAllEdits', () => {
    const store = createGridStore({
      data,
      columns,
      getRowId: (r) => r.id,
      batchEditMode: true,
    });

    store.getState().commitCellEdit('1', 'name', 'Alice Updated', 'Alice');
    expect(store.getState().getPendingChanges()).toEqual({ '1': { name: 'Alice Updated' } });

    const committed = store.getState().commitAllEdits();
    expect(committed).toEqual([
      { rowId: '1', columnId: 'name', previousValue: undefined, nextValue: 'Alice Updated' },
    ]);
    expect(store.getState().getPendingChanges()).toEqual({});

    store.getState().stageCellEdit('2', 'salary', 95000, 80000);
    store.getState().discardAllEdits();
    expect(store.getState().getPendingChanges()).toEqual({});
  });

  it('computes group rollups and table summary aggregations', () => {
    const aggCols: ColumnDef<Employee>[] = columns.map((c) =>
      c.id === 'salary'
        ? { ...c, aggregate: 'sum' as const, aggregateLabel: 'Total' }
        : c.id === 'name'
          ? { ...c, aggregate: 'count' as const }
          : c,
    );
    const store = createGridStore({
      data,
      columns: aggCols,
      getRowId: (r) => r.id,
      enableGrouping: true,
      grouping: ['department'],
    });

    const res = processGridData(store.getState());
    expect(res.summary.salary).toBe(480000);
    expect(res.summary.name).toBe(5);
    const engGroup = res.rows.find((r) => r.type === 'group' && r.groupValue === 'Engineering');
    expect(engGroup?.groupCount).toBe(2);
    expect(engGroup?.aggregations?.salary).toBe(230000);
  });

  it('serializes cell range to TSV and parses/validates bulk paste edits', () => {
    const store = createGridStore({
      data,
      columns: columns.map((c) =>
        c.id === 'name' ? { ...c, enableEditing: false } : c,
      ),
      getRowId: (r) => r.id,
    });
    const res = processGridData(store.getState());
    const tsv = serializeRangeToTsv(res.rows, columns, {
      start: { rowIndex: 0, columnIndex: 0 },
      end: { rowIndex: 1, columnIndex: 2 },
    });
    expect(tsv).toBe('Alice\tEngineering\t120000\nBob\tSales\t80000');

    const matrix = parseTsvClipboard('IgnoredName\tR&D\t150000\r\n');
    const edits = buildPasteEdits({
      rows: res.rows,
      columns: store.getState().columns,
      anchor: { rowIndex: 0, columnIndex: 0 },
      matrix,
    });
    expect(edits).toEqual([
      { rowId: '1', columnId: 'department', previousValue: 'Engineering', nextValue: 'R&D', error: undefined },
      { rowId: '1', columnId: 'salary', previousValue: 120000, nextValue: 150000, error: undefined },
    ]);
  });

  it('resolves custom i18n labels, dir, and supports custom CSV delimiter', () => {
    const store = createGridStore({
      data,
      columns,
      getRowId: (r) => r.id,
      csvDelimiter: ';',
      dir: 'rtl',
      labels: { exportCsv: 'Exporter CSV', pageOf: 'Page {page}/{total}' },
    });

    expect(store.getState().dir).toBe('rtl');
    expect(store.getState().csvDelimiter).toBe(';');
    expect(store.getState().labels.exportCsv).toBe('Exporter CSV');
    expect(store.getState().labels.pageOf).toBe('Page {page}/{total}');
    expect(store.getState().labels.noRows).toBe('No rows to display');

    const csv = exportToCsv(data.slice(0, 1), columns.slice(0, 2), {
      delimiter: store.getState().csvDelimiter,
    });
    expect(csv).toBe('Name;Department\nAlice;Engineering');
  });

  it('safely handles isEditableElement in Node/SSR when HTMLElement is undefined', () => {
    const orig = globalThis.HTMLElement;
    // @ts-expect-error simulate Node runtime without HTMLElement
    delete globalThis.HTMLElement;
    try {
      expect(isEditableElement(null)).toBe(false);
      expect(isEditableElement({} as EventTarget)).toBe(false);
    } finally {
      globalThis.HTMLElement = orig;
    }
  });

  it('records timestamped audit events with actorId for cell edits, batch commits, undo/redo, and exports', () => {
    const events: import('../types').GridAuditEvent[] = [];
    const store = createGridStore({
      data,
      columns,
      getRowId: (r) => r.id,
      batchEditMode: true,
      auditActorId: 'user-42',
      onAuditEvent: (evt) => events.push(evt),
    });

    store.getState().commitCellEdit('1', 'name', 'Alice A.', 'Alice');
    store.getState().undo();
    store.getState().redo();
    store.getState().commitAllEdits();
    store.getState().recordAuditEvent('export', { mode: 'csv', rowCount: 5 });

    expect(events.map((e) => e.type)).toEqual([
      'cellEdit',
      'undo',
      'redo',
      'batchCommit',
      'export',
    ]);
    for (const evt of events) {
      expect(evt.actorId).toBe('user-42');
      expect(typeof evt.timestamp).toBe('number');
    }
    expect(store.getState().editHistory.past[0].actorId).toBe('user-42');
    expect(typeof store.getState().editHistory.past[0].timestamp).toBe('number');
  });
});

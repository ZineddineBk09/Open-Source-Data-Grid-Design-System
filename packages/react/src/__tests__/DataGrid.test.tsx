import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { createGridStore } from '@zineddinebk/grid-core';
import { DataGrid, GridPagination } from '../components/DataGrid';
import { generateEmployees, employeeColumns } from '../../../../apps/storybook/src/sampleData';

describe('DataGrid', () => {
  it('renders grid with data', () => {
    const data = generateEmployees(10);
    render(
      <DataGrid
        data={data}
        columns={employeeColumns}
        getRowId={(row) => row.id}
        height={400}
      />,
    );

    expect(screen.getByRole('grid')).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /name/i })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: /department/i })).toBeInTheDocument();
  });

  it('renders toolbar with search', () => {
    const data = generateEmployees(5);
    render(
      <DataGrid
        data={data}
        columns={employeeColumns}
        getRowId={(row) => row.id}
        enableGlobalFilter
        height={400}
      />,
    );

    expect(screen.getByPlaceholderText('Search all columns...')).toBeInTheDocument();
  });

  it('targets filtered row on keyboard Enter edit and preserves numeric type', () => {
    const data = generateEmployees(5);
    const onCellEdit = vi.fn();
    const { container } = render(
      <DataGrid
        data={data}
        columns={employeeColumns}
        getRowId={(row) => row.id}
        initialState={{ globalFilter: data[3].email }}
        height={400}
        onCellEdit={onCellEdit}
      />,
    );

    const grid = screen.getByRole('grid');
    // Move focus to column index 4 (salary) on row index 0 (data[3])
    for (let i = 0; i < 4; i++) {
      fireEvent.keyDown(grid, { key: 'ArrowRight' });
    }
    fireEvent.keyDown(grid, { key: 'Enter' });

    const input = container.querySelector('.osdg-cell .osdg-input') as HTMLInputElement;
    expect(input).toBeInTheDocument();
    fireEvent.change(input, { target: { value: '135000' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onCellEdit).toHaveBeenCalledWith(data[3].id, 'salary', 135000);
  });

  it('cancels edit on Escape without committing on blur', () => {
    const data = generateEmployees(3);
    const onCellEdit = vi.fn();
    const { container } = render(
      <DataGrid
        data={data}
        columns={employeeColumns}
        getRowId={(row) => row.id}
        height={400}
        onCellEdit={onCellEdit}
      />,
    );

    const firstCell = container.querySelector('.osdg-row .osdg-cell')!;
    fireEvent.doubleClick(firstCell);
    const input = container.querySelector('.osdg-cell .osdg-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Changed' } });
    fireEvent.keyDown(input, { key: 'Escape' });
    fireEvent.blur(input);

    expect(onCellEdit).not.toHaveBeenCalled();
  });

  it('records edit history for nested tree child rows', () => {
    interface Node {
      id: string;
      name: string;
      children?: Node[];
    }
    const tree: Node[] = [
      { id: 'p1', name: 'Parent', children: [{ id: 'c1', name: 'Child' }] },
    ];
    const onCellEdit = vi.fn();
    const { container } = render(
      <DataGrid<Node>
        data={tree}
        columns={[{ id: 'name', accessorKey: 'name', header: 'Name' }]}
        getRowId={(r) => r.id}
        getSubRows={(r) => r.children}
        enableTreeData
        height={300}
        onCellEdit={onCellEdit}
      />,
    );

    const cells = container.querySelectorAll('.osdg-row .osdg-cell');
    fireEvent.doubleClick(cells[1]);
    const input = container.querySelector('.osdg-cell .osdg-input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Updated Child' } });
    fireEvent.keyDown(input, { key: 'Enter' });

    expect(onCellEdit).toHaveBeenCalledWith('c1', 'name', 'Updated Child');
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onCellEdit).toHaveBeenLastCalledWith('c1', 'name', 'Child');
  });

  it('blocks editing when enableEditing is false or isCellEditable returns false', () => {
    const data = generateEmployees(2);
    const cols = employeeColumns.map((col, idx) =>
      idx === 0
        ? { ...col, enableEditing: false }
        : idx === 1
          ? { ...col, isCellEditable: ({ row }: { row: { id: string } }) => row.id !== '1' }
          : col,
    );
    const { container } = render(
      <DataGrid
        data={data}
        columns={cols}
        getRowId={(r) => r.id}
        enableExport={false}
        height={300}
      />,
    );

    expect(screen.queryByRole('button', { name: /export csv/i })).not.toBeInTheDocument();

    const firstRowCells = container.querySelectorAll('.osdg-row')[0].querySelectorAll('.osdg-cell');
    fireEvent.doubleClick(firstRowCells[0]);
    expect(container.querySelector('.osdg-cell .osdg-input')).not.toBeInTheDocument();

    fireEvent.doubleClick(firstRowCells[1]);
    expect(container.querySelector('.osdg-cell .osdg-input')).not.toBeInTheDocument();

    const secondRowCells = container.querySelectorAll('.osdg-row')[1].querySelectorAll('.osdg-cell');
    fireEvent.doubleClick(secondRowCells[1]);
    expect(container.querySelector('.osdg-cell .osdg-input')).toBeInTheDocument();
  });

  it('renders error overlay with retry and isolates cell render crashes via ErrorBoundary', () => {
    const data = generateEmployees(2);
    const onRetry = vi.fn();
    render(
      <DataGrid
        data={data}
        columns={employeeColumns}
        getRowId={(r) => r.id}
        error="Failed to load rows"
        onRetry={onRetry}
        height={300}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Failed to load rows');
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledTimes(1);

    const onError = vi.fn();
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const crashingCols = [
      {
        id: 'boom',
        header: 'Boom',
        cell: () => {
          throw new Error('Bad cell render');
        },
      },
    ];
    render(
      <DataGrid
        data={data}
        columns={crashingCols}
        getRowId={(r) => r.id}
        onError={onError}
        height={300}
      />,
    );
    expect(screen.getByText(/Bad cell render/)).toBeInTheDocument();
    expect(onError).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });

  it('supports header sorting, column filter bar, pagination, and row selection', () => {
    const data = generateEmployees(25);
    const onRowSelectionChange = vi.fn();
    const { container } = render(
      <DataGrid
        data={data}
        columns={employeeColumns}
        getRowId={(r) => r.id}
        enableRowSelection
        showColumnFilters
        initialState={{ pagination: { pageIndex: 0, pageSize: 10 } }}
        height={400}
        onRowSelectionChange={onRowSelectionChange}
      />,
    );

    const nameHeader = screen.getByRole('columnheader', { name: /name/i });
    fireEvent.click(nameHeader);
    expect(nameHeader).toHaveAttribute('aria-sort', 'ascending');

    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();

    const firstRowCheckbox = container.querySelector('.osdg-row .osdg-checkbox') as HTMLInputElement;
    fireEvent.click(firstRowCheckbox);
    expect(onRowSelectionChange).toHaveBeenCalled();

    const deptInput = screen.getByLabelText('Filter Department');
    fireEvent.change(deptInput, { target: { value: 'Engineering' } });
    expect(screen.getByText('Page 1 of 1')).toBeInTheDocument();
  });

  it('supports Shift+click range selection without triggering range on normal clicks', () => {
    const data = generateEmployees(5);
    const onSelection = vi.fn();
    render(
      <DataGrid
        data={data}
        columns={employeeColumns}
        getRowId={(r) => r.id}
        enableRowSelection
        height={400}
        onRowSelectionChange={onSelection}
      />,
    );

    const cb1 = screen.getByLabelText('Select row 1');
    const cb4 = screen.getByLabelText('Select row 4');

    fireEvent.click(cb1);
    expect(onSelection).toHaveBeenLastCalledWith({ '1': true });

    // Normal click on row 4 only toggles row 4 (not 2 and 3)
    fireEvent.click(cb4);
    expect(onSelection).toHaveBeenLastCalledWith({ '1': true, '4': true });

    // Shift+click back to row 2 selects range 2..4
    const cb2 = screen.getByLabelText('Select row 2');
    fireEvent.click(cb2, { shiftKey: true });
    expect(onSelection).toHaveBeenLastCalledWith({ '1': true, '2': true, '3': true, '4': true });
  });

  it('updates standalone GridPagination via store subscription and pins selection column left', () => {
    const data = generateEmployees(30);
    const store = createGridStore({
      data,
      columns: employeeColumns,
      getRowId: (r) => r.id,
      initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
    });

    render(<GridPagination store={store} />);
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();

    const { container } = render(
      <DataGrid
        data={data.slice(0, 3)}
        columns={[{ ...employeeColumns[0], pin: 'left' }, ...employeeColumns.slice(1)]}
        getRowId={(r) => r.id}
        enableRowSelection
        height={300}
      />,
    );
    const selTh = container.querySelector('thead th');
    expect(selTh).toHaveClass('osdg-cell--pinned-left');
    expect((selTh as HTMLElement).style.getPropertyValue('--osdg-pin-start')).toBe('0px');
  });

  it('delegates CSV export to onExport hook with active query in server-side mode', () => {
    const data = generateEmployees(5);
    const onExport = vi.fn();
    render(
      <DataGrid
        data={data}
        columns={employeeColumns}
        getRowId={(r) => r.id}
        initialState={{ globalFilter: 'Alice', sorting: [{ id: 'salary', desc: true }] }}
        onExport={onExport}
        height={300}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
    expect(onExport).toHaveBeenCalledWith(
      expect.objectContaining({
        globalFilter: 'Alice',
        sorting: [{ id: 'salary', desc: true }],
      }),
    );
  });

  it('supports column visibility chooser and header column menu actions', () => {
    const data = generateEmployees(3);
    render(
      <DataGrid
        data={data}
        columns={employeeColumns.slice(0, 3)}
        getRowId={(r) => r.id}
        height={300}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Column menu for Email' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hide column' }));
    expect(screen.queryByRole('columnheader', { name: /email/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Toggle columns' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reset columns' }));
    expect(screen.getByRole('columnheader', { name: /email/i })).toBeInTheDocument();
  });

  it('supports typed filters, valueFormatter, cell validation, and batchEditMode Save/Discard', () => {
    const data = generateEmployees(3);
    const cols = employeeColumns.slice(0, 5).map((c) =>
      c.id === 'salary'
        ? {
            ...c,
            dataType: 'number' as const,
            valueFormatter: ({ value }: { value: unknown }) => `$${value}`,
            validate: (v: unknown) => (Number(v) < 0 ? 'Must be non-negative' : null),
          }
        : c.id === 'department'
          ? { ...c, filterOptions: ['Engineering', 'Sales'] }
          : c,
    );
    const onBatchCommit = vi.fn();
    const { container } = render(
      <DataGrid
        data={data}
        columns={cols}
        getRowId={(r) => r.id}
        batchEditMode
        onBatchCommit={onBatchCommit}
        height={350}
      />,
    );

    expect(screen.getByLabelText('Filter Department').tagName).toBe('SELECT');
    expect(screen.getByText(`$${data[0].salary}`)).toBeInTheDocument();

    const salaryCell = container.querySelectorAll('.osdg-row')[0].querySelectorAll('.osdg-cell')[4];
    fireEvent.doubleClick(salaryCell);
    const editor = container.querySelector('.osdg-cell .osdg-input') as HTMLInputElement;
    fireEvent.change(editor, { target: { value: '-10' } });
    fireEvent.keyDown(editor, { key: 'Enter' });

    expect(salaryCell).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByRole('button', { name: /Save/i })).not.toBeInTheDocument();

    fireEvent.doubleClick(salaryCell);
    const editor2 = container.querySelector('.osdg-cell .osdg-input') as HTMLInputElement;
    fireEvent.change(editor2, { target: { value: '99999' } });
    fireEvent.keyDown(editor2, { key: 'Enter' });

    expect(screen.getByText('$99999')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Save (1)' }));
    expect(onBatchCommit).toHaveBeenCalledWith([
      { rowId: data[0].id, columnId: 'salary', previousValue: undefined, nextValue: 99999 },
    ]);
  });

  it('renders group counts/aggregations and sticky summary footer row', () => {
    const data = generateEmployees(4);
    const aggCols = employeeColumns.map((c) =>
      c.id === 'salary' ? { ...c, aggregate: 'sum' as const, aggregateLabel: 'Total' } : c,
    );
    const expectedSum = data.reduce((s, r) => s + r.salary, 0);
    const { container } = render(
      <DataGrid
        data={data}
        columns={aggCols}
        getRowId={(r) => r.id}
        enableGrouping
        grouping={['department']}
        height={400}
      />,
    );

    const footer = container.querySelector('tfoot.osdg-footer');
    expect(footer).toBeInTheDocument();
    expect(footer).toHaveTextContent(`Total: ${expectedSum}`);
  });

  it('supports Shift-arrow cell range selection and clipboard copy/paste', () => {
    const data = generateEmployees(3);
    const onCellEdit = vi.fn();
    const { container } = render(
      <DataGrid
        data={data}
        columns={employeeColumns.slice(0, 3)}
        getRowId={(r) => r.id}
        height={350}
        onCellEdit={onCellEdit}
      />,
    );

    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'ArrowRight', shiftKey: true });
    fireEvent.keyDown(grid, { key: 'ArrowDown', shiftKey: true });
    expect(container.querySelectorAll('.osdg-cell--in-range')).toHaveLength(4);

    const setData = vi.fn();
    fireEvent.copy(grid, { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith(
      'text/plain',
      `${data[0].name}\t${data[0].email}\n${data[1].name}\t${data[1].email}`,
    );

    fireEvent.paste(grid, {
      clipboardData: { getData: () => 'Pasted Name\tpasted@company.com' },
    });
    expect(onCellEdit).toHaveBeenCalledWith(data[0].id, 'name', 'Pasted Name');
    expect(onCellEdit).toHaveBeenCalledWith(data[0].id, 'email', 'pasted@company.com');
  });

  it('renders empty state with Clear filters CTA and expandable detail panels', () => {
    const data = generateEmployees(3);
    render(
      <DataGrid
        data={data}
        columns={employeeColumns.slice(0, 3)}
        getRowId={(r) => r.id}
        initialState={{ globalFilter: 'nonexistent-query-xyz' }}
        renderDetailPanel={({ row }) => <div>Detail for {row.email}</div>}
        height={400}
      />,
    );

    expect(screen.getByText('No matching rows found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByText('No matching rows found')).not.toBeInTheDocument();

    const expandButtons = screen.getAllByRole('button', { name: 'Expand details' });
    fireEvent.click(expandButtons[0]);
    expect(screen.getByText(`Detail for ${data[0].email}`)).toBeInTheDocument();
  });

  it('implements aria-activedescendant focus, ARIA row/col indices, group keyboard toggle, and keyboard column reorder', () => {
    const data = generateEmployees(4);
    const { container } = render(
      <DataGrid
        data={data}
        columns={employeeColumns.slice(0, 3)}
        getRowId={(r) => r.id}
        enableGrouping
        grouping={['department']}
        height={400}
      />,
    );

    const grid = screen.getByRole('grid');
    fireEvent.keyDown(grid, { key: 'ArrowDown' });
    fireEvent.keyDown(grid, { key: 'ArrowRight' });
    const activeId = grid.getAttribute('aria-activedescendant');
    expect(activeId).toBeTruthy();
    const focusedCell = document.getElementById(activeId!);
    expect(focusedCell).toHaveClass('osdg-cell--focused');
    expect(focusedCell).toHaveAttribute('aria-colindex', '2');

    const groupRow = container.querySelector('tr.osdg-row--group');
    expect(groupRow).toHaveAttribute('aria-rowindex', '1');
    const groupCell = groupRow!.querySelector('td')!;
    expect(groupCell).toHaveAttribute('aria-expanded', 'true');
    fireEvent.keyDown(groupCell, { key: 'Enter' });
    expect(groupCell).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Column menu for Email' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move left' }));
    const headers = screen.getAllByRole('columnheader');
    expect(headers[0]).toHaveTextContent(/Email/);
  });

  it('applies custom i18n labels, dir="rtl", and csvDelimiter in React DataGrid', () => {
    const data = generateEmployees(2);
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    let exportedBlob: Blob | undefined;
    URL.createObjectURL = vi.fn((blob: Blob | MediaSource) => {
      exportedBlob = blob as Blob;
      return 'blob:mock-i18n';
    });
    URL.revokeObjectURL = vi.fn();

    render(
      <DataGrid
        data={data}
        columns={employeeColumns.slice(0, 2)}
        getRowId={(r) => r.id}
        dir="rtl"
        csvDelimiter=";"
        labels={{
          searchPlaceholder: 'Rechercher...',
          exportCsv: 'Exporter CSV',
          pageOf: 'Page {page} sur {total}',
        }}
        height={300}
      />,
    );

    const grid = screen.getByRole('grid');
    expect(grid).toHaveAttribute('dir', 'rtl');
    expect(screen.getByPlaceholderText('Rechercher...')).toBeInTheDocument();
    expect(screen.getByText('Page 1 sur 1')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Exporter CSV' }));
    expect(exportedBlob).toBeDefined();

    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });

  it('renders initial virtual rows cleanly during React SSR via renderToString', async () => {
    const { renderToString } = await import('react-dom/server');
    const data = generateEmployees(5);
    const html = renderToString(
      <DataGrid
        data={data}
        columns={employeeColumns.slice(0, 3)}
        getRowId={(r) => r.id}
        height={400}
      />,
    );

    expect(html).toContain('role="grid"');
    expect(html).toContain(data[0].name);
    expect(html).toContain(data[2].name);
  });

  it('emits onAuditEvent on CSV export with actorId and timestamp', () => {
    const data = generateEmployees(2);
    const onAuditEvent = vi.fn();
    const originalCreateObjectURL = URL.createObjectURL;
    const originalRevokeObjectURL = URL.revokeObjectURL;
    URL.createObjectURL = vi.fn(() => 'blob:mock-audit');
    URL.revokeObjectURL = vi.fn();

    render(
      <DataGrid
        data={data}
        columns={employeeColumns.slice(0, 2)}
        getRowId={(r) => r.id}
        auditActorId="auditor-1"
        onAuditEvent={onAuditEvent}
        height={300}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /export csv/i }));
    expect(onAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'export',
        actorId: 'auditor-1',
        details: expect.objectContaining({
          mode: 'csv',
          rowCount: 2,
        }),
      }),
    );

    URL.createObjectURL = originalCreateObjectURL;
    URL.revokeObjectURL = originalRevokeObjectURL;
  });
});

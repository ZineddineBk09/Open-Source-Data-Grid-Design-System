import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { DataGrid } from '../components/DataGrid';
import { generateEmployees, employeeColumns } from '../data/sampleData';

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
});

import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import type { Component } from 'vue';
import DataGrid from '../components/DataGrid.vue';
import { generateEmployees, employeeColumns, type Employee } from '../../../../apps/storybook/src/sampleData';

const TypedDataGrid = DataGrid as unknown as Component;

describe('DataGrid', () => {
  it('renders grid with data', () => {
    const data = generateEmployees(10);
    const wrapper = mount(TypedDataGrid, {
      props: {
        data,
        columns: employeeColumns,
        getRowId: (row: Employee) => row.id,
        height: 400,
      },
    });

    expect(wrapper.find('[role="grid"]').exists()).toBe(true);
    expect(wrapper.text()).toContain('Name');
    expect(wrapper.text()).toContain(data[0].name);
  });

  it('renders cleanly with empty data without crashing', () => {
    const wrapper = mount(TypedDataGrid, {
      props: {
        data: [],
        columns: employeeColumns,
        getRowId: (row: Employee) => row.id,
        height: 400,
      },
    });

    expect(wrapper.find('[role="grid"]').exists()).toBe(true);
    expect(wrapper.findAll('tbody tr')).toHaveLength(0);
    expect(wrapper.text()).toContain('No rows');
  });

  it('supports sorting, global filtering, inline edit + undo, and error retry', async () => {
    const data = generateEmployees(5);
    const wrapper = mount(TypedDataGrid, {
      props: {
        data,
        columns: employeeColumns,
        getRowId: (row: Employee) => row.id,
        enableGlobalFilter: true,
        height: 400,
      },
    });

    await wrapper.find('thead th').trigger('click');
    expect(wrapper.find('thead th').text()).toContain('↑');

    const search = wrapper.find('input[type="search"]');
    await search.setValue(data[2].email);
    expect(wrapper.findAll('tbody tr')).toHaveLength(1);

    const firstCell = wrapper.find('tbody tr td');
    await firstCell.trigger('dblclick');
    const editor = wrapper.find('tbody tr td input');
    await editor.setValue('Edited Vue Name');
    await editor.trigger('keydown.enter');

    expect(wrapper.emitted('cellEdit')?.[0]).toEqual([data[2].id, 'name', 'Edited Vue Name']);

    const undoBtn = wrapper.findAll('button').find((b) => b.text().includes('Undo'))!;
    await undoBtn.trigger('click');
    expect(wrapper.emitted('cellEdit')?.[1]).toEqual([data[2].id, 'name', data[2].name]);

    const onRetry = vi.fn();
    const errWrapper = mount(TypedDataGrid, {
      props: {
        data,
        columns: employeeColumns,
        getRowId: (row: Employee) => row.id,
        error: 'Network timeout',
        onRetry,
        height: 400,
      },
    });
    expect(errWrapper.find('[role="alert"]').text()).toContain('Network timeout');
    await errWrapper.find('[role="alert"] button').trigger('click');
    expect(errWrapper.emitted('retry')).toBeTruthy();
  });

  it('supports Shift-range selection, resize handles, full pagination, and keyboard navigation in Vue', async () => {
    const data = generateEmployees(15);
    const wrapper = mount(TypedDataGrid, {
      props: {
        data,
        columns: employeeColumns,
        getRowId: (row: Employee) => row.id,
        enableRowSelection: true,
        initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
        height: 400,
      },
    });

    expect(wrapper.findAll('.osdg-resize-handle').length).toBe(employeeColumns.length);
    expect(wrapper.find('[aria-label="Rows per page"]').exists()).toBe(true);
    expect(wrapper.find('[aria-label="Last page"]').exists()).toBe(true);

    const cb1 = wrapper.find('[aria-label="Select row 1"]');
    const cb4 = wrapper.find('[aria-label="Select row 4"]');
    await cb1.trigger('click');
    await cb1.trigger('change');
    // Normal click on row 4 should NOT select rows 2 & 3
    await cb4.trigger('click', { shiftKey: false });
    await cb4.trigger('change');
    const emits = wrapper.emitted('rowSelectionChange') as Array<[Record<string, boolean>]>;
    expect(emits.at(-1)?.[0]).toEqual({ '1': true, '4': true });

    // Shift+click on row 2 selects range 2..4
    const cb2 = wrapper.find('[aria-label="Select row 2"]');
    await cb2.trigger('click', { shiftKey: true });
    await cb2.trigger('change');
    expect(emits.at(-1)?.[0]).toEqual({ '1': true, '2': true, '3': true, '4': true });

    // Keyboard Enter edits focused cell
    await wrapper.find('[role="grid"]').trigger('keydown', { key: 'Enter' });
    expect(wrapper.find('tbody tr td input.osdg-input').exists()).toBe(true);
  });

  it('renders empty state and expandable #detail slot in Vue', async () => {
    const data = generateEmployees(2);
    const wrapper = mount(TypedDataGrid, {
      props: {
        data,
        columns: employeeColumns.slice(0, 3),
        getRowId: (row: Employee) => row.id,
        initialState: { globalFilter: 'does-not-exist-xyz' },
        height: 400,
      },
      slots: {
        detail: ({ row }: { row: Employee }) => `Detail for ${row.email}`,
      },
    });

    expect(wrapper.text()).toContain('No matching rows found');
    const clearBtn = wrapper.findAll('button').find((b) => b.text() === 'Clear filters')!;
    await clearBtn.trigger('click');
    expect(wrapper.text()).not.toContain('No matching rows found');

    const expandBtn = wrapper.find('[aria-label="Expand details"]');
    await expandBtn.trigger('click');
    expect(wrapper.text()).toContain(`Detail for ${data[0].email}`);
  });

  it('supports batchEditMode, summary footer aggregations, dir="rtl", custom labels, and onAuditEvent in Vue', async () => {
    const data = generateEmployees(3);
    const onAuditEvent = vi.fn();
    const aggCols = employeeColumns.slice(0, 6).map((c) =>
      c.id === 'salary'
        ? { ...c, dataType: 'number' as const, aggregate: 'sum' as const, aggregateLabel: 'Total' }
        : c,
    );

    const wrapper = mount(TypedDataGrid, {
      props: {
        data,
        columns: aggCols,
        getRowId: (row: Employee) => row.id,
        batchEditMode: true,
        showSummaryFooter: true,
        dir: 'rtl',
        labels: { exportCsv: 'Exporter CSV', save: 'Enregistrer' },
        auditActorId: 'vue-auditor',
        onAuditEvent,
        height: 400,
      },
    });

    const grid = wrapper.find('[role="grid"]');
    expect(grid.attributes('dir')).toBe('rtl');
    expect(wrapper.find('tfoot.osdg-footer').text()).toContain('Total:');

    const firstCell = wrapper.find('tbody tr td.osdg-cell');
    await firstCell.trigger('dblclick');
    const editor = wrapper.find('tbody tr td input.osdg-input');
    await editor.setValue('Vue Edited');
    await editor.trigger('keydown.enter');

    expect(wrapper.find('td.osdg-cell--dirty').exists()).toBe(true);
    const saveBtn = wrapper.findAll('button').find((b) => b.text().includes('Enregistrer (1)'))!;
    expect(saveBtn).toBeDefined();
    await saveBtn.trigger('click');
    expect(wrapper.emitted('batchCommit')).toHaveLength(1);
    expect(onAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'batchCommit',
        actorId: 'vue-auditor',
      }),
    );
  });
});

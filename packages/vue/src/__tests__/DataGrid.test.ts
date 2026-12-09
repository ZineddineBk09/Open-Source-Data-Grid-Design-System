import { describe, it, expect, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import type { Component } from 'vue';
import DataGrid from '../components/DataGrid.vue';
import { generateEmployees, employeeColumns, type Employee } from '../data/sampleData';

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
});

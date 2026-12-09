import { ref, watch, onUnmounted, computed, type Ref, type ComputedRef } from 'vue';
import {
  createGridStore,
  createGridPipeline,
  getOrderedColumns,
  DENSITY_ROW_HEIGHT,
  type GridOptions,
  type GridState,
  type GridStore,
  type GridStoreInstance,
} from '@zineddinebk/grid-core';

type OptionsInput<T> = Ref<GridOptions<T>> | ComputedRef<GridOptions<T>> | GridOptions<T>;

function resolveOptions<T>(options: OptionsInput<T>): GridOptions<T> {
  if (typeof options === 'object' && options !== null && 'value' in options) {
    return options.value as GridOptions<T>;
  }
  return options as GridOptions<T>;
}

export function useDataGrid<T>(
  options: OptionsInput<T>,
  externalStore?: GridStoreInstance<T>,
) {
  const initial = resolveOptions(options);
  const store = externalStore ?? (createGridStore(initial) as GridStoreInstance<T>);
  const state = ref(store.getState() as GridStore<T>);

  const unsubscribe = store.subscribe((newState) => {
    state.value = newState as GridStore<T>;
  });

  if (typeof options === 'object' && options !== null && 'value' in options) {
    watch(
      options as Ref<GridOptions<T>>,
      (newOptions, oldOptions) => {
        const delta: Partial<GridOptions<T>> = {};
        if (newOptions.data !== oldOptions?.data) delta.data = newOptions.data;
        if (newOptions.columns !== oldOptions?.columns) delta.columns = newOptions.columns;
        if (newOptions.getRowId !== oldOptions?.getRowId) delta.getRowId = newOptions.getRowId;
        if (newOptions.getSubRows !== oldOptions?.getSubRows) delta.getSubRows = newOptions.getSubRows;
        if (newOptions.enableRowSelection !== oldOptions?.enableRowSelection) {
          delta.enableRowSelection = newOptions.enableRowSelection;
        }
        if (newOptions.enableMultiRowSelection !== oldOptions?.enableMultiRowSelection) {
          delta.enableMultiRowSelection = newOptions.enableMultiRowSelection;
        }
        if (newOptions.enableColumnResizing !== oldOptions?.enableColumnResizing) {
          delta.enableColumnResizing = newOptions.enableColumnResizing;
        }
        if (newOptions.enableGrouping !== oldOptions?.enableGrouping) {
          delta.enableGrouping = newOptions.enableGrouping;
        }
        if (newOptions.enableGlobalFilter !== oldOptions?.enableGlobalFilter) {
          delta.enableGlobalFilter = newOptions.enableGlobalFilter;
        }
        if (newOptions.enableExport !== oldOptions?.enableExport) {
          delta.enableExport = newOptions.enableExport;
        }
        if (newOptions.onExport !== oldOptions?.onExport) {
          delta.onExport = newOptions.onExport;
        }
        if (newOptions.batchEditMode !== oldOptions?.batchEditMode) {
          delta.batchEditMode = newOptions.batchEditMode;
        }
        if (newOptions.enableTreeData !== oldOptions?.enableTreeData) {
          delta.enableTreeData = newOptions.enableTreeData;
        }
        if (newOptions.manualPagination !== oldOptions?.manualPagination) {
          delta.manualPagination = newOptions.manualPagination;
        }
        if (newOptions.manualSorting !== oldOptions?.manualSorting) {
          delta.manualSorting = newOptions.manualSorting;
        }
        if (newOptions.manualFiltering !== oldOptions?.manualFiltering) {
          delta.manualFiltering = newOptions.manualFiltering;
        }
        if (newOptions.pageCount !== oldOptions?.pageCount) {
          delta.pageCount = newOptions.pageCount;
        }
        if (newOptions.error !== oldOptions?.error) {
          delta.error = newOptions.error;
        }
        if (newOptions.onError !== oldOptions?.onError) {
          delta.onError = newOptions.onError;
        }
        if (newOptions.density !== oldOptions?.density && newOptions.density !== undefined) {
          delta.density = newOptions.density;
        }
        if (newOptions.grouping !== oldOptions?.grouping && newOptions.grouping !== undefined) {
          delta.grouping = newOptions.grouping;
        }
        if (newOptions.csvDelimiter !== oldOptions?.csvDelimiter && newOptions.csvDelimiter !== undefined) {
          delta.csvDelimiter = newOptions.csvDelimiter;
        }
        if (newOptions.labels !== oldOptions?.labels) {
          delta.labels = newOptions.labels;
        }
        if (newOptions.dir !== oldOptions?.dir) {
          delta.dir = newOptions.dir;
        }
        if (newOptions.auditActorId !== oldOptions?.auditActorId) {
          delta.auditActorId = newOptions.auditActorId;
        }
        if (newOptions.onAuditEvent !== oldOptions?.onAuditEvent) {
          delta.onAuditEvent = newOptions.onAuditEvent;
        }

        if (Object.keys(delta).length > 0) {
          store.getState().syncOptions(delta);
        }
      },
      { deep: false },
    );
  }

  onUnmounted(() => unsubscribe());

  const runPipeline = createGridPipeline<T>();
  const processed = computed(() => runPipeline(state.value as GridState<T>));
  const orderedColumns = computed(() => getOrderedColumns(state.value as GridState<T>));
  const rowHeight = computed(() => DENSITY_ROW_HEIGHT[state.value.density]);

  return { store, state, processed, orderedColumns, rowHeight };
}

export type UseDataGridReturn<T> = ReturnType<typeof useDataGrid<T>>;

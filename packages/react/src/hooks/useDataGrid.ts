import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import {
  createGridStore,
  createGridPipeline,
  getOrderedColumns,
  DENSITY_ROW_HEIGHT,
  type GridOptions,
  type GridStore,
  type GridStoreInstance,
} from '@zineddinebk/grid-core';

export function useDataGrid<T>(options: GridOptions<T>, externalStore?: GridStoreInstance<T>) {
  const storeRef = useRef<GridStoreInstance<T> | null>(externalStore ?? null);
  const optionsRef = useRef(options);
  const pipelineRef = useRef<ReturnType<typeof createGridPipeline<T>> | null>(null);

  if (!storeRef.current) {
    storeRef.current = externalStore ?? createGridStore(options);
  }
  if (!pipelineRef.current) {
    pipelineRef.current = createGridPipeline<T>();
  }

  useEffect(() => {
    const prev = optionsRef.current;
    optionsRef.current = options;
    const store = storeRef.current!;

    const delta: Partial<GridOptions<T>> = {};
    if (prev.data !== options.data) delta.data = options.data;
    if (prev.columns !== options.columns) delta.columns = options.columns;
    if (prev.getRowId !== options.getRowId) delta.getRowId = options.getRowId;
    if (prev.getSubRows !== options.getSubRows) delta.getSubRows = options.getSubRows;
    if (prev.enableRowSelection !== options.enableRowSelection) {
      delta.enableRowSelection = options.enableRowSelection;
    }
    if (prev.enableMultiRowSelection !== options.enableMultiRowSelection) {
      delta.enableMultiRowSelection = options.enableMultiRowSelection;
    }
    if (prev.enableColumnResizing !== options.enableColumnResizing) {
      delta.enableColumnResizing = options.enableColumnResizing;
    }
    if (prev.enableGrouping !== options.enableGrouping) {
      delta.enableGrouping = options.enableGrouping;
    }
    if (prev.enableGlobalFilter !== options.enableGlobalFilter) {
      delta.enableGlobalFilter = options.enableGlobalFilter;
    }
    if (prev.enableExport !== options.enableExport) {
      delta.enableExport = options.enableExport;
    }
    if (prev.onExport !== options.onExport) {
      delta.onExport = options.onExport;
    }
    if (prev.batchEditMode !== options.batchEditMode) {
      delta.batchEditMode = options.batchEditMode;
    }
    if (prev.enableTreeData !== options.enableTreeData) {
      delta.enableTreeData = options.enableTreeData;
    }
    if (prev.manualPagination !== options.manualPagination) {
      delta.manualPagination = options.manualPagination;
    }
    if (prev.manualSorting !== options.manualSorting) {
      delta.manualSorting = options.manualSorting;
    }
    if (prev.manualFiltering !== options.manualFiltering) {
      delta.manualFiltering = options.manualFiltering;
    }
    if (prev.pageCount !== options.pageCount) {
      delta.pageCount = options.pageCount;
    }
    if (prev.error !== options.error) {
      delta.error = options.error;
    }
    if (prev.onError !== options.onError) {
      delta.onError = options.onError;
    }
    if (prev.density !== options.density && options.density !== undefined) {
      delta.density = options.density;
    }
    if (prev.grouping !== options.grouping && options.grouping !== undefined) {
      delta.grouping = options.grouping;
    }
    if (prev.csvDelimiter !== options.csvDelimiter && options.csvDelimiter !== undefined) {
      delta.csvDelimiter = options.csvDelimiter;
    }
    if (prev.labels !== options.labels) {
      delta.labels = options.labels;
    }
    if (prev.dir !== options.dir) {
      delta.dir = options.dir;
    }
    if (prev.auditActorId !== options.auditActorId) {
      delta.auditActorId = options.auditActorId;
    }
    if (prev.onAuditEvent !== options.onAuditEvent) {
      delta.onAuditEvent = options.onAuditEvent;
    }

    if (Object.keys(delta).length > 0) {
      store.getState().syncOptions(delta);
    }
  }, [options]);

  const subscribe = useCallback(
    (onStoreChange: () => void) => storeRef.current!.subscribe(onStoreChange),
    [],
  );

  const getSnapshot = useCallback(() => storeRef.current!.getState(), []);
  const getServerSnapshot = getSnapshot;

  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const processed = useMemo(() => pipelineRef.current!(state), [state]);
  const orderedColumns = useMemo(
    () =>
      getOrderedColumns({
        columns: state.columns,
        columnOrder: state.columnOrder,
        columnPinning: state.columnPinning,
        columnVisibility: state.columnVisibility,
      } as typeof state),
    [state.columns, state.columnOrder, state.columnPinning, state.columnVisibility],
  );
  const rowHeight = DENSITY_ROW_HEIGHT[state.density];

  return {
    store: storeRef.current,
    state: state as GridStore<T>,
    processed,
    orderedColumns,
    rowHeight,
  };
}

export type UseDataGridReturn<T> = ReturnType<typeof useDataGrid<T>>;

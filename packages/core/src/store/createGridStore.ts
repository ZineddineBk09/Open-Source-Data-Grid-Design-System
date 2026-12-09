import { createStore } from 'zustand/vanilla';
import {
  createEditHistory,
  pushEdit,
  redoEdit,
  undoEdit,
  type EditAction,
} from '../history/editHistory';
import { resolveGridLabels } from '../i18n';
import type {
  ColumnDef,
  ColumnPinningState,
  Density,
  EditingCell,
  FilterOperator,
  FocusedCell,
  GridOptions,
  GridState,
  GridStore,
  GridStoreActions,
  GridViewState,
  PaginationState,
  SortingState,
} from '../types';
import { toggleSelectionRange } from '../pipeline/paginate';

function defaultGetRowId<T>(row: T, index: number): string {
  return String((row as Record<string, unknown>).id ?? index);
}

function buildInitialPinning<T>(columns: ColumnDef<T>[]): ColumnPinningState {
  const left: string[] = [];
  const right: string[] = [];

  for (const col of columns) {
    if (col.pin === 'left') left.push(col.id);
    if (col.pin === 'right') right.push(col.id);
  }

  return { left, right };
}

function createInitialState<T>(options: GridOptions<T>): GridState<T> {
  const getRowId = options.getRowId ?? defaultGetRowId;

  return {
    data: options.data,
    columns: options.columns,
    getRowId,
    getSubRows: options.getSubRows,
    sorting: options.initialState?.sorting ?? [],
    columnFilters: options.initialState?.columnFilters ?? [],
    globalFilter: options.initialState?.globalFilter ?? '',
    pagination: options.initialState?.pagination ?? { pageIndex: 0, pageSize: 50 },
    rowSelection: options.initialState?.rowSelection ?? {},
    columnSizing: options.initialState?.columnSizing ?? {},
    columnVisibility: options.initialState?.columnVisibility ?? {},
    columnOrder: options.initialState?.columnOrder ?? options.columns.map((c) => c.id),
    columnPinning: options.initialState?.columnPinning ?? buildInitialPinning(options.columns),
    grouping: options.initialState?.grouping ?? options.grouping ?? [],
    expandedGroups: options.initialState?.expandedGroups ?? {},
    expandedTreeRows: options.initialState?.expandedTreeRows ?? {},
    expandedDetailRows: options.initialState?.expandedDetailRows ?? {},
    editingCell: options.initialState?.editingCell ?? null,
    pendingEdits: options.initialState?.pendingEdits ?? {},
    editErrors: options.initialState?.editErrors ?? {},
    batchEditMode: options.batchEditMode ?? false,
    focusedCell: options.initialState?.focusedCell ?? null,
    cellRange: options.initialState?.cellRange ?? null,
    lastSelectedRowId: options.initialState?.lastSelectedRowId ?? null,
    density: options.initialState?.density ?? options.density ?? 'default',
    enableRowSelection: options.enableRowSelection ?? false,
    enableMultiRowSelection: options.enableMultiRowSelection ?? true,
    enableColumnResizing: options.enableColumnResizing ?? true,
    enableGrouping: options.enableGrouping ?? false,
    enableGlobalFilter: options.enableGlobalFilter ?? true,
    enableExport: options.enableExport ?? true,
    csvDelimiter: options.csvDelimiter ?? ',',
    labels: resolveGridLabels(options.labels),
    dir: options.dir,
    auditActorId: options.auditActorId,
    onAuditEvent: options.onAuditEvent,
    onExport: options.onExport,
    enableTreeData: options.enableTreeData ?? !!options.getSubRows,
    manualPagination: options.manualPagination ?? false,
    manualSorting: options.manualSorting ?? false,
    manualFiltering: options.manualFiltering ?? false,
    isLoading: false,
    error: options.error ?? null,
    onError: options.onError,
    pageCount: options.pageCount,
    editHistory: createEditHistory(),
  };
}

function reconcileColumnOrder<T>(existingOrder: string[], columns: ColumnDef<T>[]): string[] {
  const incomingIds = new Set(columns.map((c) => c.id));
  const retained = existingOrder.filter((id) => incomingIds.has(id));
  const retainedSet = new Set(retained);
  const added = columns.filter((c) => !retainedSet.has(c.id)).map((c) => c.id);
  return [...retained, ...added];
}

function reconcilePinning<T>(
  existing: ColumnPinningState,
  prevColumns: ColumnDef<T>[],
  nextColumns: ColumnDef<T>[],
): ColumnPinningState {
  const prevIds = new Set(prevColumns.map((c) => c.id));
  const nextIds = new Set(nextColumns.map((c) => c.id));
  const left = existing.left.filter((id) => nextIds.has(id));
  const right = existing.right.filter((id) => nextIds.has(id));
  const pinnedSet = new Set([...left, ...right]);

  for (const col of nextColumns) {
    if (!prevIds.has(col.id) && !pinnedSet.has(col.id)) {
      if (col.pin === 'left') left.push(col.id);
      if (col.pin === 'right') right.push(col.id);
    }
  }
  return { left, right };
}

export function createGridStore<T>(options: GridOptions<T>) {
  const initialState = createInitialState(options);

  return createStore<GridStore<T>>((set, get) => {
    const emitAudit = (
      type: import('../types').GridAuditEventType,
      details: Record<string, unknown> = {},
    ) => {
      const handler = get().onAuditEvent;
      if (!handler) return;
      handler({
        type,
        timestamp: Date.now(),
        actorId: get().auditActorId,
        details,
      });
    };

    return {
    ...initialState,

    syncOptions: (nextOptions) => {
      const current = get();
      const patch: Partial<GridState<T>> = {};

      if (nextOptions.data !== undefined && nextOptions.data !== current.data) {
        patch.data = nextOptions.data;
      }

      if (nextOptions.columns !== undefined && nextOptions.columns !== current.columns) {
        patch.columns = nextOptions.columns;
        patch.columnOrder = reconcileColumnOrder(current.columnOrder, nextOptions.columns);
        patch.columnPinning = reconcilePinning(current.columnPinning, current.columns, nextOptions.columns);
      }

      if (nextOptions.getRowId !== undefined && nextOptions.getRowId !== current.getRowId) {
        patch.getRowId = nextOptions.getRowId;
      }
      if (nextOptions.getSubRows !== current.getSubRows && 'getSubRows' in nextOptions) {
        patch.getSubRows = nextOptions.getSubRows;
      }
      if (
        nextOptions.enableRowSelection !== undefined &&
        nextOptions.enableRowSelection !== current.enableRowSelection
      ) {
        patch.enableRowSelection = nextOptions.enableRowSelection;
      }
      if (
        nextOptions.enableMultiRowSelection !== undefined &&
        nextOptions.enableMultiRowSelection !== current.enableMultiRowSelection
      ) {
        patch.enableMultiRowSelection = nextOptions.enableMultiRowSelection;
      }
      if (
        nextOptions.enableColumnResizing !== undefined &&
        nextOptions.enableColumnResizing !== current.enableColumnResizing
      ) {
        patch.enableColumnResizing = nextOptions.enableColumnResizing;
      }
      if (nextOptions.enableGrouping !== undefined && nextOptions.enableGrouping !== current.enableGrouping) {
        patch.enableGrouping = nextOptions.enableGrouping;
      }
      if (
        nextOptions.enableGlobalFilter !== undefined &&
        nextOptions.enableGlobalFilter !== current.enableGlobalFilter
      ) {
        patch.enableGlobalFilter = nextOptions.enableGlobalFilter;
      }
      if (nextOptions.enableExport !== undefined && nextOptions.enableExport !== current.enableExport) {
        patch.enableExport = nextOptions.enableExport;
      }
      if (nextOptions.csvDelimiter !== undefined && nextOptions.csvDelimiter !== current.csvDelimiter) {
        patch.csvDelimiter = nextOptions.csvDelimiter;
      }
      if (nextOptions.labels !== undefined) {
        patch.labels = resolveGridLabels(nextOptions.labels);
      }
      if ('dir' in nextOptions && nextOptions.dir !== current.dir) {
        patch.dir = nextOptions.dir;
      }
      if ('auditActorId' in nextOptions && nextOptions.auditActorId !== current.auditActorId) {
        patch.auditActorId = nextOptions.auditActorId;
      }
      if ('onAuditEvent' in nextOptions && nextOptions.onAuditEvent !== current.onAuditEvent) {
        patch.onAuditEvent = nextOptions.onAuditEvent;
      }
      if ('onExport' in nextOptions && nextOptions.onExport !== current.onExport) {
        patch.onExport = nextOptions.onExport;
      }
      if (nextOptions.batchEditMode !== undefined && nextOptions.batchEditMode !== current.batchEditMode) {
        patch.batchEditMode = nextOptions.batchEditMode;
      }
      if (nextOptions.enableTreeData !== undefined && nextOptions.enableTreeData !== current.enableTreeData) {
        patch.enableTreeData = nextOptions.enableTreeData;
      }
      if (
        nextOptions.manualPagination !== undefined &&
        nextOptions.manualPagination !== current.manualPagination
      ) {
        patch.manualPagination = nextOptions.manualPagination;
      }
      if (nextOptions.manualSorting !== undefined && nextOptions.manualSorting !== current.manualSorting) {
        patch.manualSorting = nextOptions.manualSorting;
      }
      if (nextOptions.manualFiltering !== undefined && nextOptions.manualFiltering !== current.manualFiltering) {
        patch.manualFiltering = nextOptions.manualFiltering;
      }
      if ('pageCount' in nextOptions && nextOptions.pageCount !== current.pageCount) {
        patch.pageCount = nextOptions.pageCount;
      }
      if ('error' in nextOptions && nextOptions.error !== current.error) {
        patch.error = nextOptions.error ?? null;
      }
      if ('onError' in nextOptions && nextOptions.onError !== current.onError) {
        patch.onError = nextOptions.onError;
      }
      if (nextOptions.density !== undefined && nextOptions.density !== current.density) {
        patch.density = nextOptions.density;
      }
      if (nextOptions.grouping !== undefined && nextOptions.grouping !== current.grouping) {
        patch.grouping = nextOptions.grouping;
      }

      if (Object.keys(patch).length > 0) {
        set(patch);
      }
    },

    setData: (data) => set({ data }),

    setColumns: (columns) => {
      const current = get();
      set({
        columns,
        columnOrder: reconcileColumnOrder(current.columnOrder, columns),
        columnPinning: reconcilePinning(current.columnPinning, current.columns, columns),
      });
    },

    setSorting: (sorting) => set({ sorting, pagination: { ...get().pagination, pageIndex: 0 } }),

    toggleSorting: (columnId, multi = false) => {
      const current = get().sorting;
      const existing = current.find((s) => s.id === columnId);

      let next: SortingState[];

      if (!existing) {
        next = multi ? [...current, { id: columnId, desc: false }] : [{ id: columnId, desc: false }];
      } else if (!existing.desc) {
        next = multi
          ? current.map((s) => (s.id === columnId ? { ...s, desc: true } : s))
          : [{ id: columnId, desc: true }];
      } else {
        next = multi ? current.filter((s) => s.id !== columnId) : [];
      }

      set({ sorting: next, pagination: { ...get().pagination, pageIndex: 0 } });
    },

    setColumnFilters: (columnFilters) =>
      set({ columnFilters, pagination: { ...get().pagination, pageIndex: 0 } }),

    setColumnFilter: (columnId, operator, value) => {
      const filters = get().columnFilters.filter((f) => f.id !== columnId);
      const normalizedValue = value ?? '';
      // Persist operator even before a value is entered; empty values are ignored by applyFilters
      if (normalizedValue !== '' || operator !== 'contains') {
        filters.push({ id: columnId, operator, value: normalizedValue });
      }
      set({ columnFilters: filters, pagination: { ...get().pagination, pageIndex: 0 } });
    },

    clearColumnFilter: (columnId) => {
      set({
        columnFilters: get().columnFilters.filter((f) => f.id !== columnId),
        pagination: { ...get().pagination, pageIndex: 0 },
      });
    },

    setGlobalFilter: (globalFilter) =>
      set({ globalFilter, pagination: { ...get().pagination, pageIndex: 0 } }),

    setPagination: (pagination) =>
      set({ pagination: { ...get().pagination, ...pagination } }),

    setPageIndex: (pageIndex) =>
      set({ pagination: { ...get().pagination, pageIndex: Math.max(0, Math.floor(pageIndex) || 0) } }),

    setPageSize: (pageSize) =>
      set({
        pagination: {
          ...get().pagination,
          pageSize: Math.max(1, Math.floor(pageSize) || 1),
          pageIndex: 0,
        },
      }),

    setPageCount: (pageCount) => set({ pageCount }),

    toggleRowSelection: (rowId) => {
      const { rowSelection, enableMultiRowSelection } = get();
      const isSelected = !!rowSelection[rowId];

      if (!enableMultiRowSelection) {
        set({ rowSelection: isSelected ? {} : { [rowId]: true }, lastSelectedRowId: rowId });
        return;
      }

      const next = { ...rowSelection };
      if (isSelected) {
        delete next[rowId];
      } else {
        next[rowId] = true;
      }
      set({ rowSelection: next, lastSelectedRowId: rowId });
    },

    selectRowWithRange: (rowId, shiftKey, visibleRowIds) => {
      const { rowSelection, lastSelectedRowId, enableMultiRowSelection } = get();
      if (shiftKey && lastSelectedRowId && enableMultiRowSelection && visibleRowIds?.length) {
        const next = toggleSelectionRange(rowSelection, visibleRowIds, lastSelectedRowId, rowId);
        set({ rowSelection: next, lastSelectedRowId: rowId });
        return;
      }
      get().toggleRowSelection(rowId);
    },

    setRowSelection: (rowSelection) => set({ rowSelection }),

    toggleAllRowsSelected: (rowIds) => {
      const { rowSelection } = get();
      const allSelected = rowIds.length > 0 && rowIds.every((id) => rowSelection[id]);

      if (allSelected) {
        const next = { ...rowSelection };
        for (const id of rowIds) delete next[id];
        set({ rowSelection: next });
      } else {
        const next = { ...rowSelection };
        for (const id of rowIds) next[id] = true;
        set({ rowSelection: next });
      }
    },

    setColumnSizing: (columnId, size) => {
      const column = get().columns.find((c) => c.id === columnId);
      const minSize = column?.minSize ?? 50;
      const maxSize = column?.maxSize ?? 600;
      const clamped = Math.max(minSize, Math.min(maxSize, size));
      set({ columnSizing: { ...get().columnSizing, [columnId]: clamped } });
    },

    setColumnVisibility: (columnVisibility) => set({ columnVisibility }),

    toggleColumnVisibility: (columnId) => {
      const col = get().columns.find((c) => c.id === columnId);
      if (col?.enableHiding === false) return;
      const current = get().columnVisibility;
      const isVisible = current[columnId] !== false;
      set({ columnVisibility: { ...current, [columnId]: !isVisible } });
    },

    resetColumns: () => {
      const cols = get().columns;
      set({
        columnOrder: cols.map((c) => c.id),
        columnSizing: {},
        columnVisibility: {},
        columnPinning: buildInitialPinning(cols),
      });
    },

    getViewState: (): GridViewState => {
      const s = get();
      return {
        columnOrder: s.columnOrder,
        columnSizing: s.columnSizing,
        columnVisibility: s.columnVisibility,
        columnPinning: s.columnPinning,
        sorting: s.sorting,
        columnFilters: s.columnFilters,
        density: s.density,
        grouping: s.grouping,
      };
    },

    applyViewState: (view) => {
      const patch: Partial<GridState<T>> = {};
      if (view.columnOrder) patch.columnOrder = view.columnOrder;
      if (view.columnSizing) patch.columnSizing = view.columnSizing;
      if (view.columnVisibility) patch.columnVisibility = view.columnVisibility;
      if (view.columnPinning) patch.columnPinning = view.columnPinning;
      if (view.sorting) patch.sorting = view.sorting;
      if (view.columnFilters) patch.columnFilters = view.columnFilters;
      if (view.density) patch.density = view.density;
      if (view.grouping) patch.grouping = view.grouping;
      if (Object.keys(patch).length > 0) set(patch);
    },

    setColumnOrder: (columnOrder) => set({ columnOrder }),

    reorderColumn: (fromColumnId, toColumnId) => {
      if (!fromColumnId || fromColumnId === toColumnId) return;
      const order = [...get().columnOrder];
      const fromIdx = order.indexOf(fromColumnId);
      const toIdx = order.indexOf(toColumnId);
      if (fromIdx === -1 || toIdx === -1) return;
      order.splice(fromIdx, 1);
      order.splice(toIdx, 0, fromColumnId);
      set({ columnOrder: order });
    },

    setColumnPinning: (pinning) =>
      set({ columnPinning: { ...get().columnPinning, ...pinning } }),

    pinColumn: (columnId, position) => {
      const { columnPinning } = get();
      const left = columnPinning.left.filter((id) => id !== columnId);
      const right = columnPinning.right.filter((id) => id !== columnId);

      if (position === 'left') left.push(columnId);
      if (position === 'right') right.push(columnId);

      set({ columnPinning: { left, right } });
    },

    setGrouping: (grouping) => set({ grouping }),

    toggleGroupExpanded: (groupId) => {
      const { expandedGroups } = get();
      const isExpanded = expandedGroups[groupId] !== false;
      set({ expandedGroups: { ...expandedGroups, [groupId]: !isExpanded } });
    },

    toggleTreeRowExpanded: (rowId) => {
      const { expandedTreeRows } = get();
      const isExpanded = expandedTreeRows[rowId] !== false;
      set({ expandedTreeRows: { ...expandedTreeRows, [rowId]: !isExpanded } });
    },

    toggleDetailRowExpanded: (rowId) => {
      const { expandedDetailRows } = get();
      set({
        expandedDetailRows: {
          ...expandedDetailRows,
          [rowId]: !expandedDetailRows[rowId],
        },
      });
    },

    setEditingCell: (editingCell) => set({ editingCell }),

    setCellRange: (cellRange) => set({ cellRange }),

    commitCellEdit: (rowId, columnId, nextValue, previousValue) => {
      const s = get();
      const errKey = `${rowId}::${columnId}`;
      const nextErrors = { ...s.editErrors };
      delete nextErrors[errKey];

      if (s.batchEditMode) {
        const rowEdits = { ...(s.pendingEdits[rowId] ?? {}), [columnId]: nextValue };
        const nextPending = { ...s.pendingEdits, [rowId]: rowEdits };
        const nextHistory =
          previousValue !== undefined
            ? pushEdit(s.editHistory, {
                rowId,
                columnId,
                previousValue,
                nextValue,
                actorId: s.auditActorId,
              })
            : s.editHistory;
        set({
          pendingEdits: nextPending,
          editErrors: nextErrors,
          editHistory: nextHistory,
          editingCell: null,
        });
        emitAudit('cellEdit', { rowId, columnId, previousValue, nextValue, staged: true });
        return;
      }

      const nextHistory =
        previousValue !== undefined
          ? pushEdit(s.editHistory, {
              rowId,
              columnId,
              previousValue,
              nextValue,
              actorId: s.auditActorId,
            })
          : s.editHistory;
      set({ editHistory: nextHistory, editErrors: nextErrors, editingCell: null });
      emitAudit('cellEdit', { rowId, columnId, previousValue, nextValue, staged: false });
    },

    stageCellEdit: (rowId, columnId, nextValue, previousValue) => {
      const s = get();
      const errKey = `${rowId}::${columnId}`;
      const nextErrors = { ...s.editErrors };
      delete nextErrors[errKey];
      const rowEdits = { ...(s.pendingEdits[rowId] ?? {}), [columnId]: nextValue };
      const nextHistory =
        previousValue !== undefined
          ? pushEdit(s.editHistory, {
              rowId,
              columnId,
              previousValue,
              nextValue,
              actorId: s.auditActorId,
            })
          : s.editHistory;
      set({
        pendingEdits: { ...s.pendingEdits, [rowId]: rowEdits },
        editErrors: nextErrors,
        editHistory: nextHistory,
        editingCell: null,
      });
      emitAudit('cellEdit', { rowId, columnId, previousValue, nextValue, staged: true });
    },

    setCellError: (rowId, columnId, error) => {
      const key = `${rowId}::${columnId}`;
      const next = { ...get().editErrors };
      if (error) {
        next[key] = error;
      } else {
        delete next[key];
      }
      set({ editErrors: next });
    },

    commitAllEdits: () => {
      const s = get();
      const actions: EditAction[] = [];
      for (const [rowId, cols] of Object.entries(s.pendingEdits)) {
        for (const [columnId, nextValue] of Object.entries(cols)) {
          actions.push({ rowId, columnId, previousValue: undefined, nextValue });
        }
      }
      set({ pendingEdits: {}, editErrors: {} });
      emitAudit('batchCommit', { count: actions.length, edits: actions });
      return actions;
    },

    discardAllEdits: () => {
      set({ pendingEdits: {}, editErrors: {}, editingCell: null });
    },

    getPendingChanges: () => get().pendingEdits,

    setFocusedCell: (focusedCell) => set({ focusedCell }),

    setDensity: (density) => set({ density }),

    setIsLoading: (isLoading) => set({ isLoading }),

    setError: (error) => set({ error }),

    pushEditHistory: (action: EditAction) => {
      set({
        editHistory: pushEdit(get().editHistory, {
          ...action,
          actorId: action.actorId ?? get().auditActorId,
        }),
      });
    },

    recordAuditEvent: (type, details = {}) => {
      emitAudit(type, details);
    },

    undo: () => {
      const { history, action } = undoEdit(get().editHistory);
      if (action) {
        set({ editHistory: history });
        emitAudit('undo', {
          rowId: action.rowId,
          columnId: action.columnId,
          previousValue: action.previousValue,
          nextValue: action.nextValue,
        });
      }
      return action;
    },

    redo: () => {
      const { history, action } = redoEdit(get().editHistory);
      if (action) {
        set({ editHistory: history });
        emitAudit('redo', {
          rowId: action.rowId,
          columnId: action.columnId,
          previousValue: action.previousValue,
          nextValue: action.nextValue,
        });
      }
      return action;
    },

    resetState: () => set(createInitialState(options)),
  };
  });
}

export type GridStoreInstance<T> = ReturnType<typeof createGridStore<T>>;

export function subscribeToStore<T>(
  store: GridStoreInstance<T>,
  listener: (state: GridStore<T>) => void,
): () => void {
  return store.subscribe(listener);
}

export type { GridStoreActions, FilterOperator, SortingState, PaginationState, EditingCell, FocusedCell, Density };

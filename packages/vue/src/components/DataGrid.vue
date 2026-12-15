<script setup lang="ts" generic="T">
import { computed, nextTick, ref, useId, useSlots } from 'vue';
import {
  getCellValue,
  safeGetCellValue,
  getColumnSize,
  coerceCellValue,
  isCellEditable,
  isCellInRange,
  normalizeCellRange,
  getVirtualItems,
  getVirtualScrollMetrics,
  exportToCsv,
  downloadCsv,
  serializeRangeToTsv,
  parseTsvClipboard,
  buildPasteEdits,
  themeToCssVars,
  defaultDarkTheme,
  isEditableElement,
  handleGridKeyCommand,
  type GridOptions,
  type GridStoreInstance,
  type Density,
  type GridTheme,
  type RowModel,
  type ColumnDef,
  type EditAction,
} from '@zineddinebk/grid-core';
import { useDataGrid } from '../composables/useDataGrid';
import { useColumnResize } from '../composables/useColumnResize';
import ColumnFilterBar from './ColumnFilterBar.vue';
import GridPagination from './GridPagination.vue';

export interface DataGridProps<T> extends GridOptions<T> {
  dark?: boolean;
  theme?: GridTheme;
  height?: number | string;
  showToolbar?: boolean;
  showPagination?: boolean;
  showColumnFilters?: boolean;
  showColumnChooser?: boolean;
  showSummaryFooter?: boolean;
  showUndoRedo?: boolean;
  isLoading?: boolean;
  store?: GridStoreInstance<T>;
}

const props = withDefaults(defineProps<DataGridProps<T>>(), {
  dark: false,
  theme: undefined,
  height: 500,
  showToolbar: true,
  showPagination: true,
  showColumnFilters: true,
  showColumnChooser: true,
  showSummaryFooter: undefined,
  showUndoRedo: true,
  isLoading: false,
  store: undefined,
  enableRowSelection: false,
  enableMultiRowSelection: true,
  enableColumnResizing: true,
  enableGlobalFilter: true,
  enableExport: true,
});

const emit = defineEmits<{
  cellEdit: [rowId: string, columnId: string, value: unknown];
  batchCommit: [edits: EditAction[]];
  rowSelectionChange: [selection: Record<string, boolean>];
  retry: [];
}>();

const gridId = useId();
const scrollRef = ref<HTMLElement | null>(null);
const dragColumnId = ref<string | null>(null);
const chooserOpen = ref(false);
const openMenuColId = ref<string | null>(null);
const shiftPressed = ref(false);
const editValue = ref('');
const editCancelled = ref(false);
const editInputRef = ref<HTMLInputElement | null>(null);
const scrollTop = ref(0);

const gridOptions = computed(() => ({
  data: props.data,
  columns: props.columns,
  getRowId: props.getRowId,
  getSubRows: props.getSubRows,
  enableTreeData: props.enableTreeData,
  enableRowSelection: props.enableRowSelection,
  enableMultiRowSelection: props.enableMultiRowSelection,
  enableColumnResizing: props.enableColumnResizing,
  enableGrouping: props.enableGrouping,
  enableGlobalFilter: props.enableGlobalFilter,
  enableExport: props.enableExport,
  onExport: props.onExport,
  batchEditMode: props.batchEditMode,
  manualPagination: props.manualPagination,
  manualSorting: props.manualSorting,
  manualFiltering: props.manualFiltering,
  pageCount: props.pageCount,
  error: props.error,
  onError: props.onError,
  density: props.density,
  initialState: props.initialState,
  grouping: props.grouping,
  csvDelimiter: props.csvDelimiter,
  labels: props.labels,
  dir: props.dir,
  auditActorId: props.auditActorId,
  onAuditEvent: props.onAuditEvent,
}));

const { store, state, processed, orderedColumns, rowHeight } = useDataGrid(
  gridOptions,
  props.store,
);
const { startResize } = useColumnResize(store);
const columns = computed(() => orderedColumns.value.all);

const densityClass = computed(() => {
  if (state.value.density === 'compact') return 'osdg-density-compact';
  if (state.value.density === 'comfortable') return 'osdg-density-comfortable';
  return '';
});

const gridThemeStyle = computed(() => {
  const t = props.theme ?? (props.dark ? defaultDarkTheme : undefined);
  return t ? themeToCssVars(t) : {};
});

const leftPinnedLastId = computed(() => orderedColumns.value.left.at(-1)?.id);
const rightPinnedFirstId = computed(() => orderedColumns.value.right[0]?.id);

const slots = useSlots();
const hasDetailSlot = computed(() => !!slots.detail);

const pinOffsets = computed(() => {
  const offsets: Record<string, number> = {};
  let leftOffset = (props.enableRowSelection ? 48 : 0) + (hasDetailSlot.value ? 36 : 0);
  for (const col of orderedColumns.value.left) {
    offsets[`left-${col.id}`] = leftOffset;
    leftOffset += getColumnSize(col, state.value.columnSizing);
  }
  let rightOffset = 0;
  for (const col of [...orderedColumns.value.right].reverse()) {
    offsets[`right-${col.id}`] = rightOffset;
    rightOffset += getColumnSize(col, state.value.columnSizing);
  }
  return offsets;
});

const canUndo = computed(() => state.value.editHistory.past.length > 0);
const canRedo = computed(() => state.value.editHistory.future.length > 0);
const hasSummaryFooter = computed(
  () => props.showSummaryFooter ?? columns.value.some((c) => c.aggregate != null),
);
const pendingCount = computed(() =>
  Object.values(state.value.pendingEdits).reduce(
    (sum, cols) => sum + Object.keys(cols).length,
    0,
  ),
);

const tableWidth = computed(() => {
  let total = (props.enableRowSelection ? 48 : 0) + (hasDetailSlot.value ? 36 : 0);
  for (const col of columns.value) {
    total += getColumnSize(col, state.value.columnSizing);
  }
  return total;
});

const hasActiveFilters = computed(
  () => state.value.columnFilters.length > 0 || state.value.globalFilter.trim() !== '',
);
const isEmpty = computed(
  () =>
    processed.value.rows.length === 0 &&
    !props.isLoading &&
    !state.value.isLoading &&
    (props.error ?? state.value.error) == null,
);

const virtualTotalSize = computed(
  () => getVirtualScrollMetrics(processed.value.rows.length, rowHeight.value).domTotalSize,
);

const virtualItems = computed(() =>
  getVirtualItems(
    scrollTop.value,
    scrollRef.value?.clientHeight ?? 500,
    processed.value.rows.length,
    rowHeight.value,
    10,
  ),
);

function onScroll(e: Event) {
  scrollTop.value = (e.target as HTMLElement).scrollTop;
}

function getSortDirection(columnId: string): 'asc' | 'desc' | false {
  const sort = state.value.sorting.find((s) => s.id === columnId);
  if (!sort) return false;
  return sort.desc ? 'desc' : 'asc';
}

function getAriaSort(columnId: string): 'ascending' | 'descending' | 'none' {
  const dir = getSortDirection(columnId);
  if (dir === 'asc') return 'ascending';
  if (dir === 'desc') return 'descending';
  return 'none';
}

function handleToggleSelection(rowId: string, shiftKey = false) {
  const ids = processed.value.rows
    .filter((r: RowModel<T>) => r.original != null)
    .map((r) => r.id);
  store.getState().selectRowWithRange(rowId, shiftKey, ids);
  emit('rowSelectionChange', store.getState().rowSelection);
}

function handleToggleSelectAll() {
  const ids = processed.value.rows
    .filter((r: RowModel<T>) => r.original != null)
    .map((r) => r.id);
  store.getState().toggleAllRowsSelected(ids);
  emit('rowSelectionChange', store.getState().rowSelection);
}

function startEdit(
  rowId: string,
  columnId: string,
  value: unknown,
  row?: T | null,
  col?: ColumnDef<T>,
) {
  if (row && col && !isCellEditable(row, col)) return;
  editCancelled.value = false;
  store.getState().setEditingCell({ rowId, columnId });
  editValue.value = String(value ?? '');
  nextTick(() => {
    const el = Array.isArray(editInputRef.value) ? editInputRef.value[0] : editInputRef.value;
    el?.focus();
  });
}

function cancelEdit() {
  editCancelled.value = true;
  store.getState().setEditingCell(null);
}

function commitEdit(rowId: string, columnId: string) {
  if (editCancelled.value) {
    editCancelled.value = false;
    return;
  }
  const row = processed.value.rowMap.get(rowId);
  const col = state.value.columns.find((c) => c.id === columnId) as ColumnDef<T> | undefined;
  let nextValue: unknown = editValue.value;
  let prev: unknown;
  if (row && col) {
    prev = getCellValue(row as T, col);
    nextValue = coerceCellValue(editValue.value, col, row as T, prev);
    if (col.validate) {
      const validationError = col.validate(nextValue, row as T);
      if (validationError) {
        store.getState().setCellError(rowId, columnId, validationError);
        store.getState().setEditingCell(null);
        return;
      }
    }
  }
  store.getState().commitCellEdit(rowId, columnId, nextValue, prev);
  if (!state.value.batchEditMode) {
    emit('cellEdit', rowId, columnId, nextValue);
  }
}

function handleUndo() {
  const action = store.getState().undo();
  if (action) emit('cellEdit', action.rowId, action.columnId, action.previousValue);
}

function handleRedo() {
  const action = store.getState().redo();
  if (action) emit('cellEdit', action.rowId, action.columnId, action.nextValue);
}

function pinClass(colId: string): string {
  const left = pinOffsets.value[`left-${colId}`];
  const right = pinOffsets.value[`right-${colId}`];
  let cls = '';
  if (left != null) {
    cls = 'osdg-cell--pinned-left';
    if (colId === leftPinnedLastId.value) cls += ' osdg-cell--pinned-left-last';
  }
  if (right != null) {
    cls = 'osdg-cell--pinned-right';
    if (colId === rightPinnedFirstId.value) cls += ' osdg-cell--pinned-right-first';
  }
  return cls;
}

function cellPinStyle(colId: string, width: number) {
  const style: Record<string, string> = {
    width: `${width}px`,
    minWidth: `${width}px`,
    maxWidth: `${width}px`,
  };
  const left = pinOffsets.value[`left-${colId}`];
  const right = pinOffsets.value[`right-${colId}`];
  if (left != null) {
    style.insetInlineStart = `${left}px`;
    style['--osdg-pin-start'] = `${left}px`;
  }
  if (right != null) {
    style.insetInlineEnd = `${right}px`;
    style['--osdg-pin-end'] = `${right}px`;
  }
  return style;
}

function isGroupingHeader(row: RowModel<T>) {
  return row.type === 'group' && row.original == null;
}

function isTreeParent(row: RowModel<T>) {
  return row.type === 'group' && row.original != null;
}

async function handleExport() {
  const s = store.getState();
  const orderedCols = orderedColumns.value.all;
  const selectedIds = Object.entries(s.rowSelection)
    .filter(([, v]) => v)
    .map(([id]) => id);

  if (s.onExport) {
    const exportColumnIds = orderedCols
      .filter((c) => c.enableExport !== false)
      .map((c) => c.id);
    s.recordAuditEvent('export', {
      mode: 'server',
      selectedCount: selectedIds.length,
      columnIds: exportColumnIds,
    });
    await s.onExport({
      sorting: s.sorting,
      columnFilters: s.columnFilters,
      globalFilter: s.globalFilter,
      selectedRowIds: selectedIds,
      columnIds: exportColumnIds,
    });
    return;
  }

  const selectedSet = new Set(selectedIds);
  const rows =
    selectedIds.length > 0
      ? processed.value.flatData.filter((r, i) => selectedSet.has(s.getRowId(r, i)))
      : processed.value.flatData;
  s.recordAuditEvent('export', {
    mode: 'csv',
    rowCount: rows.length,
    columnIds: orderedCols
      .filter((c) => c.enableExport !== false)
      .map((c) => c.id),
  });
  downloadCsv(exportToCsv(rows, orderedCols, { delimiter: s.csvDelimiter }), 'grid-export.csv');
}

function handleKeyDown(e: KeyboardEvent) {
  if (isEditableElement(e.target)) return;

  const { handled } = handleGridKeyCommand({
    key: e.key,
    ctrlKey: e.ctrlKey || e.metaKey,
    shiftKey: e.shiftKey,
    store,
    processedRows: processed.value.rows,
    orderedColumns: columns.value as ColumnDef<T>[],
    onEdit: (rowId, columnId) => {
      const row = processed.value.rowMap.get(rowId);
      const col = columns.value.find((c) => c.id === columnId) as ColumnDef<T> | undefined;
      if (row && col) {
        startEdit(rowId, columnId, getCellValue(row as T, col), row as T, col);
      }
    },
    onUndo: handleUndo,
    onRedo: handleRedo,
  });

  if (handled) {
    e.preventDefault();
  }
}

function handleFocusCell(rowIndex: number, columnIndex: number, shiftKey = false) {
  const s = store.getState();
  const next = { rowIndex, columnIndex };
  s.setFocusedCell(next);
  if (shiftKey && s.focusedCell) {
    const anchor = s.cellRange?.start ?? s.focusedCell;
    s.setCellRange({ start: anchor, end: next });
  } else {
    s.setCellRange({ start: next, end: next });
  }
}

function handleCopy(e: ClipboardEvent) {
  if (isEditableElement(e.target)) return;
  const s = store.getState();
  const range =
    s.cellRange ??
    (s.focusedCell ? { start: s.focusedCell, end: s.focusedCell } : null);
  if (!range) return;
  const tsv = serializeRangeToTsv(processed.value.rows, columns.value as ColumnDef<T>[], range);
  if (!tsv) return;
  e.preventDefault();
  e.clipboardData?.setData('text/plain', tsv);
}

function handlePaste(e: ClipboardEvent) {
  if (isEditableElement(e.target)) return;
  const text = e.clipboardData?.getData('text/plain');
  if (!text) return;
  const s = store.getState();
  const anchor = s.cellRange
    ? (() => {
        const { minRow, minCol } = normalizeCellRange(s.cellRange);
        return { rowIndex: minRow, columnIndex: minCol };
      })()
    : (s.focusedCell ?? { rowIndex: 0, columnIndex: 0 });
  const matrix = parseTsvClipboard(text);
  const edits = buildPasteEdits({
    rows: processed.value.rows,
    columns: columns.value as ColumnDef<T>[],
    anchor,
    matrix,
  });
  if (edits.length === 0) return;
  e.preventDefault();
  for (const edit of edits) {
    if (edit.error) {
      s.setCellError(edit.rowId, edit.columnId, edit.error);
      continue;
    }
    s.commitCellEdit(edit.rowId, edit.columnId, edit.nextValue, edit.previousValue);
    if (!s.batchEditMode) {
      emit('cellEdit', edit.rowId, edit.columnId, edit.nextValue);
    }
  }
}

function reorderColumn(targetColumnId: string) {
  if (!dragColumnId.value || dragColumnId.value === targetColumnId) return;
  store.getState().reorderColumn(dragColumnId.value, targetColumnId);
  dragColumnId.value = null;
}
</script>

<template>
  <div
    :class="['osdg-grid', dark ? 'osdg-grid--dark' : '', densityClass]"
    :dir="state.dir"
    :style="{ height: typeof height === 'number' ? `${height}px` : height, ...gridThemeStyle }"
    role="grid"
    :aria-rowcount="processed.rowCount"
    :aria-colcount="columns.length"
    :aria-busy="isLoading || state.isLoading"
    :aria-activedescendant="state.focusedCell ? `${gridId}-cell-${state.focusedCell.rowIndex}-${state.focusedCell.columnIndex}` : undefined"
    tabindex="0"
    @keydown="handleKeyDown"
    @copy="handleCopy"
    @paste="handlePaste"
  >
    <div v-if="showToolbar" class="osdg-toolbar-wrap">
      <div class="osdg-toolbar" role="toolbar" aria-label="Grid toolbar">
        <slot name="toolbar">
          <input
            v-if="state.enableGlobalFilter"
            type="search"
            class="osdg-input"
            :placeholder="state.labels.searchPlaceholder"
            aria-label="Global search"
            :value="state.globalFilter"
            @input="store.getState().setGlobalFilter(($event.target as HTMLInputElement).value)"
          />
          <div style="flex: 1" />
          <template v-if="state.batchEditMode && pendingCount > 0">
            <button
              type="button"
              class="osdg-btn osdg-btn--primary"
              @click="emit('batchCommit', store.getState().commitAllEdits())"
            >
              {{ state.labels.save }} ({{ pendingCount }})
            </button>
            <button
              type="button"
              class="osdg-btn"
              @click="store.getState().discardAllEdits()"
            >
              {{ state.labels.discard }}
            </button>
          </template>
          <template v-if="showUndoRedo">
            <button type="button" class="osdg-btn" :disabled="!canUndo" aria-label="Undo" @click="handleUndo">
              {{ state.labels.undo }}
            </button>
            <button type="button" class="osdg-btn" :disabled="!canRedo" aria-label="Redo" @click="handleRedo">
              {{ state.labels.redo }}
            </button>
          </template>
          <select
            class="osdg-input"
            aria-label="Row density"
            :value="state.density"
            @change="store.getState().setDensity(($event.target as HTMLSelectElement).value as Density)"
          >
            <option value="compact">{{ state.labels.densityCompact }}</option>
            <option value="default">{{ state.labels.densityDefault }}</option>
            <option value="comfortable">{{ state.labels.densityComfortable }}</option>
          </select>
          <div v-if="showColumnChooser" class="osdg-menu-wrap">
            <button
              type="button"
              class="osdg-btn"
              aria-label="Toggle columns"
              :aria-expanded="chooserOpen"
              @click="chooserOpen = !chooserOpen"
            >
              {{ state.labels.columns }}
            </button>
            <div v-if="chooserOpen" class="osdg-menu" role="menu" aria-label="Column visibility">
              <label v-for="col in state.columns" :key="col.id" class="osdg-menu-item">
                <input
                  type="checkbox"
                  class="osdg-checkbox"
                  :checked="state.columnVisibility[col.id] !== false"
                  :disabled="col.enableHiding === false"
                  @change="store.getState().toggleColumnVisibility(col.id)"
                />
                <span>{{ col.header }}</span>
              </label>
              <button
                type="button"
                class="osdg-menu-item"
                @click="store.getState().resetColumns(); chooserOpen = false"
              >
                {{ state.labels.resetColumns }}
              </button>
            </div>
          </div>
          <button v-if="state.enableExport" type="button" class="osdg-btn osdg-btn--primary" @click="handleExport">
            {{ state.labels.exportCsv }}
          </button>
        </slot>
      </div>
      <ColumnFilterBar
        v-if="showColumnFilters"
        :store="store"
        :columns="(state.columns as ColumnDef<T>[])"
      />
    </div>

    <div ref="scrollRef" class="osdg-table-wrapper" style="position: relative" @scroll="onScroll">
      <div v-if="isLoading || state.isLoading" class="osdg-loading-overlay" role="status" aria-live="polite">
        <div class="osdg-loading-spinner" />
        {{ state.labels.loading }}
      </div>
      <div v-else-if="(error ?? state.error) != null" class="osdg-error-overlay" role="alert">
        <slot name="error" :error="error ?? state.error">
          <span>{{ (error ?? state.error) instanceof Error ? ((error ?? state.error) as Error).message : String(error ?? state.error) }}</span>
          <button type="button" class="osdg-btn" @click="emit('retry')">{{ state.labels.retry }}</button>
        </slot>
      </div>
      <table class="osdg-table" :style="{ width: `${tableWidth}px`, minWidth: '100%' }">
        <thead class="osdg-header">
          <tr role="row">
            <th v-if="hasDetailSlot" class="osdg-header-cell" style="width: 36px; min-width: 36px; max-width: 36px" role="columnheader" aria-label="Row details" />
            <th
              v-if="enableRowSelection"
              :class="['osdg-header-cell', 'osdg-cell--pinned-left', !leftPinnedLastId ? 'osdg-cell--pinned-left-last' : '']"
              :style="{ width: '48px', minWidth: '48px', maxWidth: '48px', insetInlineStart: hasDetailSlot ? '36px' : '0px', '--osdg-pin-start': hasDetailSlot ? '36px' : '0px' }"
              role="columnheader"
            >
              <input
                type="checkbox"
                class="osdg-checkbox"
                :aria-label="state.labels.selectAllRows"
                :checked="
                  processed.rows.filter((r: RowModel<T>) => r.original != null).length > 0 &&
                    processed.rows.filter((r: RowModel<T>) => r.original != null).every((r) => state.rowSelection[r.id])
                "
                @change="handleToggleSelectAll()"
              />
            </th>
            <th
              v-for="(col, colIndex) in columns"
              :key="col.id"
              :class="['osdg-header-cell', col.enableSorting !== false ? 'osdg-header-cell--sortable' : '', pinClass(col.id), openMenuColId === col.id ? 'osdg-header-cell--menu-open' : '']"
              :style="cellPinStyle(col.id, getColumnSize(col, state.columnSizing))"
              role="columnheader"
              :aria-colindex="colIndex + 1"
              :aria-sort="getAriaSort(col.id)"
              draggable="true"
              @click="col.enableSorting !== false ? store.getState().toggleSorting(col.id, $event.shiftKey) : undefined"
              @dragstart="dragColumnId = col.id"
              @dragover.prevent
              @drop="reorderColumn(col.id)"
            >
              <div style="display: flex; align-items: center; gap: 4px">
                <span style="overflow: hidden; text-overflow: ellipsis">{{ col.header }}</span>
                <span v-if="getSortDirection(col.id)" style="margin-inline-start: 4px">
                  {{ getSortDirection(col.id) === 'asc' ? '↑' : '↓' }}
                </span>
                <button
                  type="button"
                  class="osdg-header-menu-btn"
                  :aria-label="`Column menu for ${col.header}`"
                  :aria-expanded="openMenuColId === col.id"
                  @click.stop="openMenuColId = openMenuColId === col.id ? null : col.id"
                >
                  ⋮
                </button>
              </div>
              <div v-if="openMenuColId === col.id" class="osdg-menu" role="menu" @click.stop>
                <button
                  v-if="col.enableSorting !== false"
                  type="button"
                  class="osdg-menu-item"
                  @click="store.getState().setSorting([{ id: col.id, desc: false }]); openMenuColId = null"
                >
                  Sort ascending
                </button>
                <button
                  v-if="col.enableSorting !== false"
                  type="button"
                  class="osdg-menu-item"
                  @click="store.getState().setSorting([{ id: col.id, desc: true }]); openMenuColId = null"
                >
                  Sort descending
                </button>
                <button
                  type="button"
                  class="osdg-menu-item"
                  @click="store.getState().pinColumn(col.id, pinOffsets[`left-${col.id}`] != null ? false : 'left'); openMenuColId = null"
                >
                  {{ pinOffsets[`left-${col.id}`] != null ? 'Unpin from left' : 'Pin left' }}
                </button>
                <button
                  type="button"
                  class="osdg-menu-item"
                  @click="store.getState().pinColumn(col.id, pinOffsets[`right-${col.id}`] != null ? false : 'right'); openMenuColId = null"
                >
                  {{ pinOffsets[`right-${col.id}`] != null ? 'Unpin from right' : 'Pin right' }}
                </button>
                <button
                  v-if="col.enableHiding !== false"
                  type="button"
                  class="osdg-menu-item"
                  @click="store.getState().toggleColumnVisibility(col.id); openMenuColId = null"
                >
                  Hide column
                </button>
                <button
                  v-if="colIndex > 0"
                  type="button"
                  class="osdg-menu-item"
                  @click="store.getState().reorderColumn(col.id, state.columnOrder[state.columnOrder.indexOf(col.id) - 1]); openMenuColId = null"
                >
                  Move left
                </button>
                <button
                  v-if="colIndex < columns.length - 1"
                  type="button"
                  class="osdg-menu-item"
                  @click="store.getState().reorderColumn(col.id, state.columnOrder[state.columnOrder.indexOf(col.id) + 1]); openMenuColId = null"
                >
                  Move right
                </button>
              </div>
              <div
                v-if="state.enableColumnResizing && col.enableResizing !== false"
                class="osdg-resize-handle"
                role="separator"
                aria-orientation="vertical"
                :aria-label="`Resize ${col.header}`"
                @pointerdown="startResize($event, col.id, col.minSize, col.maxSize)"
                @click.stop
              />
            </th>
          </tr>
        </thead>
        <tbody :style="{ height: `${virtualTotalSize}px`, position: 'relative' }">
          <template v-for="vItem in virtualItems" :key="processed.rows[vItem.index].id">
            <tr
              :class="[
                'osdg-row',
                processed.rows[vItem.index].type === 'group' && !processed.rows[vItem.index].original ? 'osdg-row--group' : '',
                state.rowSelection[processed.rows[vItem.index].id] ? 'osdg-row--selected' : '',
              ]"
              :style="{
                height: `${rowHeight}px`,
                position: 'absolute',
                top: 0,
                insetInlineStart: 0,
                width: '100%',
                transform: `translateY(${vItem.start}px)`,
              }"
              role="row"
              :aria-rowindex="vItem.index + 1"
              :aria-selected="!!state.rowSelection[processed.rows[vItem.index].id]"
            >
              <template v-if="isGroupingHeader(processed.rows[vItem.index])">
                <td
                  class="osdg-cell"
                  role="gridcell"
                  tabindex="0"
                  :aria-expanded="processed.rows[vItem.index].isExpanded !== false"
                  :colspan="columns.length + (enableRowSelection ? 1 : 0) + (hasDetailSlot ? 1 : 0)"
                  :style="{ paddingInlineStart: `${12 + processed.rows[vItem.index].depth * 20}px`, cursor: 'pointer' }"
                  @click="store.getState().toggleGroupExpanded(processed.rows[vItem.index].id)"
                  @keydown.enter.prevent="store.getState().toggleGroupExpanded(processed.rows[vItem.index].id)"
                  @keydown.space.prevent="store.getState().toggleGroupExpanded(processed.rows[vItem.index].id)"
                >
                  {{ processed.rows[vItem.index].isExpanded !== false ? '▼' : '▶' }}
                  {{ processed.rows[vItem.index].groupValue }}
                  <span v-if="processed.rows[vItem.index].groupCount != null" style="margin-inline-start: 8px; opacity: 0.7; font-weight: 400">
                    ({{ processed.rows[vItem.index].groupCount }})
                  </span>
                </td>
              </template>
              <template v-else>
                <td v-if="hasDetailSlot" class="osdg-cell" style="width: 36px; min-width: 36px; max-width: 36px; text-align: center" role="gridcell">
                  <button
                    type="button"
                    class="osdg-header-menu-btn"
                    :aria-label="state.expandedDetailRows[processed.rows[vItem.index].id] ? 'Collapse details' : 'Expand details'"
                    :aria-expanded="!!state.expandedDetailRows[processed.rows[vItem.index].id]"
                    @click="store.getState().toggleDetailRowExpanded(processed.rows[vItem.index].id)"
                  >
                    {{ state.expandedDetailRows[processed.rows[vItem.index].id] ? '▼' : '▶' }}
                  </button>
                </td>
                <td
                  v-if="enableRowSelection"
                  :class="['osdg-cell', 'osdg-cell--pinned-left', !leftPinnedLastId ? 'osdg-cell--pinned-left-last' : '']"
                  :style="{ width: '48px', minWidth: '48px', maxWidth: '48px', insetInlineStart: hasDetailSlot ? '36px' : '0px', '--osdg-pin-start': hasDetailSlot ? '36px' : '0px', textAlign: 'center' }"
                  role="gridcell"
                >
                  <input
                    type="checkbox"
                    class="osdg-checkbox"
                    :aria-label="`Select row ${processed.rows[vItem.index].id}`"
                    :checked="!!state.rowSelection[processed.rows[vItem.index].id]"
                    @click="shiftPressed = $event.shiftKey"
                    @change="handleToggleSelection(processed.rows[vItem.index].id, shiftPressed); shiftPressed = false"
                  />
                </td>
                <td
                  v-for="(col, colIndex) in columns"
                  :id="`${gridId}-cell-${vItem.index}-${colIndex}`"
                  :key="col.id"
                  :class="[
                    'osdg-cell',
                    pinClass(col.id),
                    state.pendingEdits[processed.rows[vItem.index].id]?.[col.id] !== undefined ? 'osdg-cell--dirty' : '',
                    state.editErrors[`${processed.rows[vItem.index].id}::${col.id}`] ? 'osdg-cell--invalid' : '',
                    isCellInRange(vItem.index, colIndex, state.cellRange) ? 'osdg-cell--in-range' : '',
                    state.focusedCell?.rowIndex === vItem.index && state.focusedCell?.columnIndex === colIndex ? 'osdg-cell--focused' : '',
                  ]"
                  :title="state.editErrors[`${processed.rows[vItem.index].id}::${col.id}`]"
                  :aria-invalid="state.editErrors[`${processed.rows[vItem.index].id}::${col.id}`] ? true : undefined"
                  :aria-colindex="colIndex + 1"
                  :aria-selected="(state.focusedCell?.rowIndex === vItem.index && state.focusedCell?.columnIndex === colIndex) || undefined"
                  :style="{
                    ...cellPinStyle(col.id, getColumnSize(col, state.columnSizing)),
                    paddingInlineStart: colIndex === 0 ? `${12 + processed.rows[vItem.index].depth * 20}px` : undefined,
                  }"
                  role="gridcell"
                  @click="handleFocusCell(vItem.index, colIndex, $event.shiftKey)"
                  @dblclick="
                    startEdit(
                      processed.rows[vItem.index].id,
                      col.id,
                      getCellValue(processed.rows[vItem.index].original!, col),
                      processed.rows[vItem.index].original,
                      col,
                    )
                  "
                >
                  <template
                    v-if="
                      state.editingCell?.rowId === processed.rows[vItem.index].id &&
                        state.editingCell?.columnId === col.id
                    "
                  >
                    <slot
                      v-if="$slots[`edit-${col.id}`]"
                      :name="`edit-${col.id}`"
                      :value="getCellValue(processed.rows[vItem.index].original!, col)"
                      :row="processed.rows[vItem.index].original"
                      :column-id="col.id"
                      :on-commit="(v: unknown) => {
                        const row = processed.rows[vItem.index].original!;
                        const prev = getCellValue(row, col);
                        store.getState().commitCellEdit(processed.rows[vItem.index].id, col.id, v, prev);
                        emit('cellEdit', processed.rows[vItem.index].id, col.id, v);
                      }"
                      :on-cancel="cancelEdit"
                    />
                    <input
                      v-else
                      ref="editInputRef"
                      v-model="editValue"
                      class="osdg-input"
                      style="width: 100%"
                      @blur="commitEdit(processed.rows[vItem.index].id, col.id)"
                      @keydown.enter="commitEdit(processed.rows[vItem.index].id, col.id)"
                      @keydown.escape="cancelEdit()"
                    />
                  </template>
                  <template v-else-if="$slots[`cell-${col.id}`]">
                    <slot
                      :name="`cell-${col.id}`"
                      :value="getCellValue(processed.rows[vItem.index].original!, col)"
                      :row="processed.rows[vItem.index].original"
                      :column-id="col.id"
                    />
                  </template>
                  <template v-else-if="col.cell">
                    {{
                      col.cell({
                        row: processed.rows[vItem.index].original!,
                        rowIndex: vItem.index,
                        columnId: col.id,
                        value: safeGetCellValue(processed.rows[vItem.index].original!, col, state.onError),
                        getValue: () => safeGetCellValue(processed.rows[vItem.index].original!, col, state.onError),
                      })
                    }}
                  </template>
                  <template v-else>
                    <span
                      v-if="isTreeParent(processed.rows[vItem.index]) && colIndex === 0"
                      style="margin-inline-end: 8px; cursor: pointer"
                      @click.stop="store.getState().toggleTreeRowExpanded(processed.rows[vItem.index].id)"
                    >
                      {{ processed.rows[vItem.index].isExpanded !== false ? '▼' : '▶' }}
                    </span>
                    {{
                      col.valueFormatter
                        ? col.valueFormatter({
                          row: processed.rows[vItem.index].original!,
                          rowIndex: vItem.index,
                          columnId: col.id,
                          value: state.pendingEdits[processed.rows[vItem.index].id]?.[col.id] ?? safeGetCellValue(processed.rows[vItem.index].original!, col, state.onError),
                          getValue: () => state.pendingEdits[processed.rows[vItem.index].id]?.[col.id] ?? safeGetCellValue(processed.rows[vItem.index].original!, col, state.onError),
                        })
                        : (state.pendingEdits[processed.rows[vItem.index].id]?.[col.id] ?? safeGetCellValue(processed.rows[vItem.index].original!, col, state.onError))
                    }}
                  </template>
                </td>
              </template>
            </tr>
            <tr
              v-if="hasDetailSlot && state.expandedDetailRows[processed.rows[vItem.index].id] && processed.rows[vItem.index].original"
              class="osdg-detail-row"
              :style="{
                position: 'absolute',
                top: 0,
                insetInlineStart: 0,
                width: '100%',
                transform: `translateY(${vItem.start + rowHeight}px)`,
              }"
            >
              <td
                class="osdg-detail-cell"
                :colspan="columns.length + (enableRowSelection ? 1 : 0) + 1"
              >
                <slot name="detail" :row="processed.rows[vItem.index].original" :row-id="processed.rows[vItem.index].id" />
              </td>
            </tr>
          </template>
        </tbody>
        <tfoot v-if="hasSummaryFooter" class="osdg-footer">
          <tr role="row">
            <td v-if="hasDetailSlot" class="osdg-cell" style="width: 36px; min-width: 36px; max-width: 36px" />
            <td
              v-if="enableRowSelection"
              :class="['osdg-cell', 'osdg-cell--pinned-left', !leftPinnedLastId ? 'osdg-cell--pinned-left-last' : '']"
              :style="{ width: '48px', minWidth: '48px', maxWidth: '48px', insetInlineStart: hasDetailSlot ? '36px' : '0px', '--osdg-pin-start': hasDetailSlot ? '36px' : '0px' }"
            />
            <td
              v-for="col in columns"
              :key="col.id"
              :class="['osdg-cell', pinClass(col.id)]"
              :style="cellPinStyle(col.id, getColumnSize(col, state.columnSizing))"
              role="gridcell"
            >
              <template v-if="processed.summary[col.id] !== undefined && processed.summary[col.id] !== null">
                {{ col.aggregateLabel ? `${col.aggregateLabel}: ` : '' }}{{ processed.summary[col.id] }}
              </template>
            </td>
          </tr>
        </tfoot>
      </table>
      <div v-if="isEmpty" class="osdg-empty-overlay" role="status">
        <slot name="empty">
          <span>{{ hasActiveFilters ? state.labels.noMatchingRows : state.labels.noRows }}</span>
          <button
            v-if="hasActiveFilters"
            type="button"
            class="osdg-btn"
            @click="store.getState().setGlobalFilter(''); store.getState().setColumnFilters([])"
          >
            {{ state.labels.clearFilters }}
          </button>
        </slot>
      </div>
    </div>

    <GridPagination
      v-if="showPagination"
      :store="store"
      :page-index="state.pagination.pageIndex"
      :page-size="state.pagination.pageSize"
      :page-count="processed.pageCount"
      :row-count="processed.rowCount"
      :labels="state.labels"
    />
  </div>
</template>

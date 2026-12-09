import type { ColumnDef, FocusedCell, GridStore, KeyboardCommand, RowModel } from '../types';
import { isCellEditable } from '../utils';

const KEY_MAP: Record<string, KeyboardCommand> = {
  ArrowUp: 'moveUp',
  ArrowDown: 'moveDown',
  ArrowLeft: 'moveLeft',
  ArrowRight: 'moveRight',
  ' ': 'selectRow',
  Enter: 'editCell',
  Escape: 'cancelEdit',
  PageUp: 'pageUp',
  PageDown: 'pageDown',
};

export function getKeyboardCommand(
  key: string,
  ctrlKey: boolean,
  shiftKey: boolean,
): KeyboardCommand | null {
  if (ctrlKey && key.toLowerCase() === 'a') {
    return 'selectAll';
  }

  if (key === 'Enter' && shiftKey) {
    return 'commitEdit';
  }

  return KEY_MAP[key] ?? null;
}

export function moveFocus(
  current: FocusedCell,
  command: KeyboardCommand,
  rowCount: number,
  columnCount: number,
): FocusedCell {
  const { rowIndex, columnIndex } = current;

  switch (command) {
    case 'moveUp':
      return { rowIndex: Math.max(0, rowIndex - 1), columnIndex };
    case 'moveDown':
      return { rowIndex: Math.min(rowCount - 1, rowIndex + 1), columnIndex };
    case 'moveLeft':
      return { rowIndex, columnIndex: Math.max(0, columnIndex - 1) };
    case 'moveRight':
      return { rowIndex, columnIndex: Math.min(columnCount - 1, columnIndex + 1) };
    case 'pageUp':
      return { rowIndex: Math.max(0, rowIndex - 10), columnIndex };
    case 'pageDown':
      return { rowIndex: Math.min(rowCount - 1, rowIndex + 10), columnIndex };
    default:
      return current;
  }
}

export interface HandleGridKeyDownResult {
  handled: boolean;
}

export function handleGridKeyCommand<T>(params: {
  key: string;
  ctrlKey: boolean;
  shiftKey: boolean;
  store: { getState: () => GridStore<T> };
  processedRows: RowModel<T>[];
  orderedColumns: ColumnDef<T>[];
  onEdit?: (rowId: string, columnId: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
}): HandleGridKeyDownResult {
  const { key, ctrlKey, shiftKey, store, processedRows, orderedColumns, onEdit, onUndo, onRedo } = params;

  if (ctrlKey && key.toLowerCase() === 'z' && !shiftKey) {
    onUndo?.();
    return { handled: true };
  }
  if (ctrlKey && (key === 'Z' || (key.toLowerCase() === 'z' && shiftKey))) {
    onRedo?.();
    return { handled: true };
  }

  const command = getKeyboardCommand(key, ctrlKey, shiftKey);
  if (!command) return { handled: false };

  const state = store.getState();
  const focused = state.focusedCell ?? { rowIndex: 0, columnIndex: 0 };

  switch (command) {
    case 'moveUp':
    case 'moveDown':
    case 'moveLeft':
    case 'moveRight':
    case 'pageUp':
    case 'pageDown': {
      const next = moveFocus(focused, command, processedRows.length, orderedColumns.length);
      state.setFocusedCell(next);
      if (shiftKey) {
        const anchor = state.cellRange?.start ?? focused;
        state.setCellRange({ start: anchor, end: next });
      } else {
        state.setCellRange({ start: next, end: next });
      }
      return { handled: true };
    }
    case 'selectRow': {
      const rowModel = processedRows[focused.rowIndex];
      if (rowModel && rowModel.original != null && state.enableRowSelection) {
        state.toggleRowSelection(rowModel.id);
      }
      return { handled: true };
    }
    case 'editCell': {
      const rowModel = processedRows[focused.rowIndex];
      const col = orderedColumns[focused.columnIndex];
      if (
        onEdit &&
        rowModel &&
        rowModel.original != null &&
        col &&
        isCellEditable(rowModel.original, col, focused.rowIndex)
      ) {
        onEdit(rowModel.id, col.id);
      }
      return { handled: true };
    }
    case 'cancelEdit':
      state.setEditingCell(null);
      return { handled: true };
    case 'selectAll':
      if (state.enableRowSelection) {
        const ids = processedRows.filter((r) => r.original != null).map((r) => r.id);
        state.toggleAllRowsSelected(ids);
      }
      return { handled: true };
    default:
      return { handled: false };
  }
}

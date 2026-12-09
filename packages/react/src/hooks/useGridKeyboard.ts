import { useCallback } from 'react';
import {
  getKeyboardCommand,
  moveFocus,
  isEditableElement,
  isCellEditable,
  type ColumnDef,
  type GridStore,
  type RowModel,
} from '@zineddinebk/grid-core';

interface UseGridKeyboardOptions<T> {
  store: { getState: () => GridStore<T> };
  processedRows: RowModel<T>[];
  orderedColumns: ColumnDef<T>[];
  onEdit?: (rowId: string, columnId: string) => void;
}

export function useGridKeyboard<T>({
  store,
  processedRows,
  orderedColumns,
  onEdit,
}: UseGridKeyboardOptions<T>) {
  const rowCount = processedRows.length;
  const columnCount = orderedColumns.length;

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      const state = store.getState();
      const command = getKeyboardCommand(e.key, e.ctrlKey || e.metaKey, e.shiftKey);
      if (!command) return;

      const focused = state.focusedCell ?? { rowIndex: 0, columnIndex: 0 };

      switch (command) {
        case 'moveUp':
        case 'moveDown':
        case 'moveLeft':
        case 'moveRight':
        case 'pageUp':
        case 'pageDown': {
          e.preventDefault();
          const next = moveFocus(focused, command, rowCount, columnCount);
          state.setFocusedCell(next);
          break;
        }
        case 'selectRow': {
          e.preventDefault();
          const rowModel = processedRows[focused.rowIndex];
          if (rowModel && rowModel.original != null && state.enableRowSelection) {
            state.toggleRowSelection(rowModel.id);
          }
          break;
        }
        case 'editCell': {
          e.preventDefault();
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
          break;
        }
        case 'cancelEdit':
          state.setEditingCell(null);
          break;
        case 'selectAll':
          e.preventDefault();
          if (state.enableRowSelection) {
            const ids = processedRows.filter((r) => r.original != null).map((r) => r.id);
            state.toggleAllRowsSelected(ids);
          }
          break;
      }
    },
    [store, processedRows, orderedColumns, rowCount, columnCount, onEdit],
  );

  return { handleKeyDown };
}

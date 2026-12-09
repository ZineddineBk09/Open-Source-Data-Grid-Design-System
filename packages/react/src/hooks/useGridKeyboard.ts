import { useCallback } from 'react';
import {
  handleGridKeyCommand,
  isEditableElement,
  type ColumnDef,
  type GridStore,
  type RowModel,
} from '@zineddinebk/grid-core';

interface UseGridKeyboardOptions<T> {
  store: { getState: () => GridStore<T> };
  processedRows: RowModel<T>[];
  orderedColumns: ColumnDef<T>[];
  onEdit?: (rowId: string, columnId: string) => void;
  onUndo?: () => void;
  onRedo?: () => void;
}

export function useGridKeyboard<T>({
  store,
  processedRows,
  orderedColumns,
  onEdit,
  onUndo,
  onRedo,
}: UseGridKeyboardOptions<T>) {
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (isEditableElement(e.target)) return;

      const { handled } = handleGridKeyCommand({
        key: e.key,
        ctrlKey: e.ctrlKey || e.metaKey,
        shiftKey: e.shiftKey,
        store,
        processedRows,
        orderedColumns,
        onEdit,
        onUndo,
        onRedo,
      });

      if (handled) {
        e.preventDefault();
      }
    },
    [store, processedRows, orderedColumns, onEdit, onUndo, onRedo],
  );

  return { handleKeyDown };
}

import { ref } from 'vue';
import type { GridStore } from '@zineddinebk/grid-core';

export function useColumnResize<T>(store: { getState: () => GridStore<T> }) {
  const startX = ref(0);
  const startWidth = ref(0);
  let rafId: number | null = null;

  function startResize(
    e: MouseEvent,
    columnId: string,
    minSize = 50,
    maxSize = 600,
  ) {
    e.preventDefault();
    e.stopPropagation();
    startX.value = e.clientX;
    const state = store.getState();
    const column = state.columns.find((c) => c.id === columnId);
    startWidth.value = state.columnSizing[columnId] ?? column?.size ?? 150;

    const onMouseMove = (moveEvent: MouseEvent) => {
      const delta = moveEvent.clientX - startX.value;
      const newSize = Math.max(minSize, Math.min(maxSize, startWidth.value + delta));
      if (rafId != null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        store.getState().setColumnSizing(columnId, newSize);
      });
    };

    const onMouseUp = () => {
      if (rafId != null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
    };

    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }

  return { startResize };
}

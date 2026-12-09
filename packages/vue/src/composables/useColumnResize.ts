import { ref } from 'vue';
import type { GridStore } from '@zineddinebk/grid-core';

export function useColumnResize<T>(store: { getState: () => GridStore<T> }) {
  const startX = ref(0);
  const startWidth = ref(0);
  let rafId: number | null = null;

  function startResize(
    e: PointerEvent | MouseEvent,
    columnId: string,
    minSize = 50,
    maxSize = 600,
  ) {
    e.preventDefault();
    e.stopPropagation();
    const target = e.currentTarget as HTMLElement | null;
    const pointerId = 'pointerId' in e ? e.pointerId : undefined;
    if (pointerId !== undefined) {
      target?.setPointerCapture?.(pointerId);
    }

    startX.value = e.clientX;
    const state = store.getState();
    const column = state.columns.find((c) => c.id === columnId);
    startWidth.value = state.columnSizing[columnId] ?? column?.size ?? 150;

    const onPointerMove = (moveEvent: PointerEvent | MouseEvent) => {
      const delta = moveEvent.clientX - startX.value;
      const newSize = Math.max(minSize, Math.min(maxSize, startWidth.value + delta));
      if (rafId != null) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = null;
        store.getState().setColumnSizing(columnId, newSize);
      });
    };

    const onPointerUp = () => {
      if (rafId != null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (pointerId !== undefined) {
        target?.releasePointerCapture?.(pointerId);
      }
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', onPointerUp);
    };

    document.addEventListener('pointermove', onPointerMove);
    document.addEventListener('pointerup', onPointerUp);
    document.addEventListener('pointercancel', onPointerUp);
  }

  return { startResize };
}

import { useCallback, useRef } from 'react';
import type { GridStore } from '@zineddinebk/grid-core';

interface UseColumnResizeOptions {
  columnId: string;
  store: { getState: () => GridStore<unknown> };
  minSize?: number;
  maxSize?: number;
}

export function useColumnResize({ columnId, store, minSize = 50, maxSize = 600 }: UseColumnResizeOptions) {
  const startX = useRef(0);
  const startWidth = useRef(0);
  const rafRef = useRef<number | null>(null);

  const onPointerDown = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      e.preventDefault();
      e.stopPropagation();
      const target = e.currentTarget;
      const pointerId = e.pointerId;
      target.setPointerCapture?.(pointerId);

      startX.current = e.clientX;
      const sizing = store.getState().columnSizing[columnId];
      const column = store.getState().columns.find((c) => c.id === columnId);
      startWidth.current = sizing ?? column?.size ?? 150;

      const onPointerMove = (moveEvent: PointerEvent) => {
        const delta = moveEvent.clientX - startX.current;
        const newSize = Math.max(minSize, Math.min(maxSize, startWidth.current + delta));
        if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
        rafRef.current = requestAnimationFrame(() => {
          rafRef.current = null;
          store.getState().setColumnSizing(columnId, newSize);
        });
      };

      const onPointerUp = () => {
        if (rafRef.current != null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
        target.releasePointerCapture?.(pointerId);
        document.removeEventListener('pointermove', onPointerMove);
        document.removeEventListener('pointerup', onPointerUp);
        document.removeEventListener('pointercancel', onPointerUp);
      };

      document.addEventListener('pointermove', onPointerMove);
      document.addEventListener('pointerup', onPointerUp);
      document.addEventListener('pointercancel', onPointerUp);
    },
    [columnId, store, minSize, maxSize],
  );

  return { onPointerDown, onMouseDown: onPointerDown };
}

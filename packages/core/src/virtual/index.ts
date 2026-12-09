import type { VirtualItem, VirtualRange } from '../types';

export const MAX_VIRTUAL_SCROLL_HEIGHT = 15_000_000;

export function getVirtualScrollMetrics(
  itemCount: number,
  itemSize: number,
  maxScrollHeight = MAX_VIRTUAL_SCROLL_HEIGHT,
): { rawTotalSize: number; domTotalSize: number; scale: number } {
  if (itemCount <= 0 || itemSize <= 0) {
    return { rawTotalSize: 0, domTotalSize: 0, scale: 1 };
  }
  const rawTotalSize = itemCount * itemSize;
  if (rawTotalSize <= maxScrollHeight) {
    return { rawTotalSize, domTotalSize: rawTotalSize, scale: 1 };
  }
  const domTotalSize = maxScrollHeight;
  return { rawTotalSize, domTotalSize, scale: domTotalSize / rawTotalSize };
}

export function getVirtualRange(
  scrollTop: number,
  viewportHeight: number,
  itemCount: number,
  itemSize: number,
  overscan = 5,
  maxScrollHeight = MAX_VIRTUAL_SCROLL_HEIGHT,
): VirtualRange {
  if (itemCount <= 0 || itemSize <= 0) {
    return { startIndex: 0, endIndex: -1, totalSize: 0, offsetY: 0 };
  }

  const { rawTotalSize, domTotalSize, scale } = getVirtualScrollMetrics(
    itemCount,
    itemSize,
    maxScrollHeight,
  );
  const safeViewport = Math.max(0, viewportHeight);
  const maxDomScroll = Math.max(0, domTotalSize - safeViewport);
  const maxRawScroll = Math.max(0, rawTotalSize - safeViewport);
  const safeScrollTop = Math.max(0, Math.min(scrollTop, maxDomScroll || domTotalSize));
  const logicalScrollTop =
    scale === 1
      ? safeScrollTop
      : maxDomScroll > 0
        ? (safeScrollTop / maxDomScroll) * maxRawScroll
        : 0;

  const startIndex = Math.max(0, Math.floor(logicalScrollTop / itemSize) - overscan);
  const visibleCount = Math.ceil(safeViewport / itemSize);
  const endIndex = Math.min(itemCount - 1, startIndex + visibleCount + overscan * 2);
  const offsetY =
    scale === 1 ? startIndex * itemSize : safeScrollTop + (startIndex * itemSize - logicalScrollTop);

  return { startIndex, endIndex, totalSize: domTotalSize, offsetY };
}

export function getVirtualItems(
  scrollTop: number,
  viewportHeight: number,
  itemCount: number,
  itemSize: number,
  overscan = 5,
  maxScrollHeight = MAX_VIRTUAL_SCROLL_HEIGHT,
): VirtualItem[] {
  if (itemCount <= 0 || itemSize <= 0) {
    return [];
  }

  const { rawTotalSize, domTotalSize, scale } = getVirtualScrollMetrics(
    itemCount,
    itemSize,
    maxScrollHeight,
  );
  const safeViewport = Math.max(0, viewportHeight);
  const maxDomScroll = Math.max(0, domTotalSize - safeViewport);
  const maxRawScroll = Math.max(0, rawTotalSize - safeViewport);
  const safeScrollTop = Math.max(0, Math.min(scrollTop, maxDomScroll || domTotalSize));
  const logicalScrollTop =
    scale === 1
      ? safeScrollTop
      : maxDomScroll > 0
        ? (safeScrollTop / maxDomScroll) * maxRawScroll
        : 0;
  const { startIndex, endIndex } = getVirtualRange(
    safeScrollTop,
    viewportHeight,
    itemCount,
    itemSize,
    overscan,
    maxScrollHeight,
  );

  const items: VirtualItem[] = [];
  for (let i = startIndex; i <= endIndex; i++) {
    const start =
      scale === 1 ? i * itemSize : safeScrollTop + (i * itemSize - logicalScrollTop);
    items.push({
      index: i,
      start,
      size: itemSize,
    });
  }

  return items;
}

export function estimateTotalHeight(itemCount: number, itemSize: number): number {
  return getVirtualScrollMetrics(itemCount, itemSize).domTotalSize;
}

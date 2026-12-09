<script setup lang="ts" generic="T">
import { computed } from 'vue';
import type { GridStore } from '@zineddinebk/grid-core';

const props = defineProps<{
  store: { getState: () => GridStore<T> };
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  rowCount: number;
}>();

const safePageSize = computed(() => Math.max(1, props.pageSize));
const safePageIndex = computed(() =>
  Math.max(0, Math.min(props.pageIndex, Math.max(0, props.pageCount - 1))),
);
const start = computed(() => safePageIndex.value * safePageSize.value + 1);
const end = computed(() => Math.min((safePageIndex.value + 1) * safePageSize.value, props.rowCount));
</script>

<template>
  <div class="osdg-pagination" role="navigation" aria-label="Pagination">
    <span>
      {{ rowCount > 0 ? `${start}–${end} of ${rowCount}` : 'No rows' }}
    </span>
    <div style="display: flex; align-items: center; gap: 8px">
      <label style="display: flex; align-items: center; gap: 4px">
        Rows per page:
        <select
          class="osdg-input"
          :value="safePageSize"
          aria-label="Rows per page"
          @change="store.getState().setPageSize(Number(($event.target as HTMLSelectElement).value))"
        >
          <option v-for="size in [10, 25, 50, 100]" :key="size" :value="size">
            {{ size }}
          </option>
        </select>
      </label>

      <button
        type="button"
        class="osdg-btn"
        :disabled="safePageIndex === 0"
        aria-label="First page"
        @click="store.getState().setPageIndex(0)"
      >
        «
      </button>
      <button
        type="button"
        class="osdg-btn"
        :disabled="safePageIndex === 0"
        aria-label="Previous page"
        @click="store.getState().setPageIndex(safePageIndex - 1)"
      >
        ‹
      </button>
      <span>Page {{ safePageIndex + 1 }} of {{ pageCount }}</span>
      <button
        type="button"
        class="osdg-btn"
        :disabled="safePageIndex >= pageCount - 1"
        aria-label="Next page"
        @click="store.getState().setPageIndex(safePageIndex + 1)"
      >
        ›
      </button>
      <button
        type="button"
        class="osdg-btn"
        :disabled="safePageIndex >= pageCount - 1"
        aria-label="Last page"
        @click="store.getState().setPageIndex(pageCount - 1)"
      >
        »
      </button>
    </div>
  </div>
</template>

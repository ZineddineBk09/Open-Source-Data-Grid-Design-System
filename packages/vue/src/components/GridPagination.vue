<script setup lang="ts" generic="T">
import { computed } from 'vue';
import type { GridLabels, GridStore } from '@zineddinebk/grid-core';

const props = defineProps<{
  store: { getState: () => GridStore<T> };
  pageIndex: number;
  pageSize: number;
  pageCount: number;
  rowCount: number;
  labels?: GridLabels;
}>();

const resolvedLabels = computed(() => props.labels ?? props.store.getState().labels);
const safePageSize = computed(() => Math.max(1, props.pageSize));
const safePageIndex = computed(() =>
  Math.max(0, Math.min(props.pageIndex, Math.max(0, props.pageCount - 1))),
);
const start = computed(() => safePageIndex.value * safePageSize.value + 1);
const end = computed(() => Math.min((safePageIndex.value + 1) * safePageSize.value, props.rowCount));
const pageText = computed(() =>
  resolvedLabels.value.pageOf
    .replace('{page}', String(safePageIndex.value + 1))
    .replace('{total}', String(props.pageCount)),
);
</script>

<template>
  <div class="osdg-pagination" role="navigation" aria-label="Pagination">
    <span>
      {{ rowCount > 0 ? `${start}–${end} of ${rowCount}` : resolvedLabels.noRows }}
    </span>
    <div style="display: flex; align-items: center; gap: 8px">
      <label style="display: flex; align-items: center; gap: 4px">
        {{ resolvedLabels.rowsPerPage }}
        <select
          class="osdg-input"
          :value="safePageSize"
          :aria-label="resolvedLabels.rowsPerPage.replace(/[:：]\s*$/, '')"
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
        :aria-label="resolvedLabels.firstPage"
        @click="store.getState().setPageIndex(0)"
      >
        «
      </button>
      <button
        type="button"
        class="osdg-btn"
        :disabled="safePageIndex === 0"
        :aria-label="resolvedLabels.previousPage"
        @click="store.getState().setPageIndex(safePageIndex - 1)"
      >
        ‹
      </button>
      <span>{{ pageText }}</span>
      <button
        type="button"
        class="osdg-btn"
        :disabled="safePageIndex >= pageCount - 1"
        :aria-label="resolvedLabels.nextPage"
        @click="store.getState().setPageIndex(safePageIndex + 1)"
      >
        ›
      </button>
      <button
        type="button"
        class="osdg-btn"
        :disabled="safePageIndex >= pageCount - 1"
        :aria-label="resolvedLabels.lastPage"
        @click="store.getState().setPageIndex(pageCount - 1)"
      >
        »
      </button>
    </div>
  </div>
</template>

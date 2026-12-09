<script setup lang="ts" generic="T">
import { ref, onMounted, onUnmounted, computed } from 'vue';
import type { ColumnDef, FilterOperator, GridStore } from '@zineddinebk/grid-core';

const OPERATORS: { value: FilterOperator; label: string }[] = [
  { value: 'contains', label: 'Contains' },
  { value: 'equals', label: 'Equals' },
  { value: 'gt', label: 'Greater than' },
  { value: 'lt', label: 'Less than' },
  { value: 'gte', label: '≥' },
  { value: 'lte', label: '≤' },
  { value: 'in', label: 'In list' },
];

const props = defineProps<{
  store: { getState: () => GridStore<T>; subscribe: (fn: () => void) => () => void };
  columns: ColumnDef<T>[];
}>();

const snap = ref(props.store.getState());
let unsub: (() => void) | undefined;

onMounted(() => {
  unsub = props.store.subscribe(() => {
    snap.value = props.store.getState();
  });
});

onUnmounted(() => unsub?.());

const filterable = computed(() => props.columns.filter((c) => c.enableFiltering !== false));
</script>

<template>
  <div v-if="filterable.length" class="osdg-filter-bar" role="group" aria-label="Column filters">
    <label v-for="column in filterable" :key="column.id" class="osdg-filter-item">
      <span class="osdg-filter-label">{{ column.header }}</span>
      <select
        class="osdg-input osdg-filter-operator"
        :value="snap.columnFilters.find((f) => f.id === column.id)?.operator ?? 'contains'"
        @change="
          store.getState().setColumnFilter(
            column.id,
            ($event.target as HTMLSelectElement).value as FilterOperator,
            snap.columnFilters.find((f) => f.id === column.id)?.value ?? '',
          )
        "
      >
        <option v-for="op in OPERATORS" :key="op.value" :value="op.value">{{ op.label }}</option>
      </select>
      <select
        v-if="column.filterOptions && column.filterOptions.length > 0"
        class="osdg-input osdg-filter-value"
        :value="String(snap.columnFilters.find((f) => f.id === column.id)?.value ?? '')"
        :aria-label="`Filter ${column.header}`"
        @change="
          store.getState().setColumnFilter(
            column.id,
            (snap.columnFilters.find((f) => f.id === column.id)?.operator ?? 'equals') as FilterOperator,
            ($event.target as HTMLSelectElement).value,
          )
        "
      >
        <option value="">{{ snap.labels.allOption }}</option>
        <option v-for="opt in column.filterOptions" :key="opt" :value="opt">{{ opt }}</option>
      </select>
      <select
        v-else-if="column.dataType === 'boolean'"
        class="osdg-input osdg-filter-value"
        :value="String(snap.columnFilters.find((f) => f.id === column.id)?.value ?? '')"
        :aria-label="`Filter ${column.header}`"
        @change="
          store.getState().setColumnFilter(
            column.id,
            'equals',
            ($event.target as HTMLSelectElement).value,
          )
        "
      >
        <option value="">{{ snap.labels.allOption }}</option>
        <option value="true">True</option>
        <option value="false">False</option>
      </select>
      <input
        v-else
        class="osdg-input osdg-filter-value"
        :type="column.dataType === 'number' ? 'number' : column.dataType === 'date' ? 'date' : 'text'"
        :value="String(snap.columnFilters.find((f) => f.id === column.id)?.value ?? '')"
        :placeholder="`Filter ${column.header}...`"
        :aria-label="`Filter ${column.header}`"
        @input="
          store.getState().setColumnFilter(
            column.id,
            (snap.columnFilters.find((f) => f.id === column.id)?.operator ?? 'contains') as FilterOperator,
            ($event.target as HTMLInputElement).value,
          )
        "
      />
    </label>
    <button
      v-if="snap.columnFilters.length"
      type="button"
      class="osdg-btn"
      @click="store.getState().setColumnFilters([])"
    >
      {{ snap.labels.clearFilters }}
    </button>
  </div>
</template>

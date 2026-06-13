<script setup lang="ts">
import { ref } from "vue";
import { NInput } from "naive-ui";
import type { FolderSearchResultDto } from "@infokes/shared";

defineProps<{
  modelValue: string;
  results: FolderSearchResultDto[];
  loading: boolean;
}>();

const emit = defineEmits<{
  "update:modelValue": [value: string];
  select: [result: FolderSearchResultDto];
}>();

const focused = ref(false);

function onSelect(result: FolderSearchResultDto): void {
  emit("select", result);
}
</script>

<template>
  <div class="search" data-testid="search">
    <NInput
      :value="modelValue"
      placeholder="Search folders"
      clearable
      size="small"
      @update:value="(value: string) => emit('update:modelValue', value)"
      @focus="focused = true"
      @blur="focused = false"
    />

    <ul
      v-if="focused && modelValue.trim().length > 0"
      class="search-results"
      data-testid="search-results"
    >
      <li v-if="loading" class="search-state">Searching</li>
      <li v-else-if="results.length === 0" class="search-state">No matches</li>
      <li
        v-for="result in results"
        v-else
        :key="result.folder.id"
        class="search-result"
        data-testid="search-result"
        @mousedown.prevent="onSelect(result)"
      >
        <span class="search-result-name">{{ result.folder.name }}</span>
        <span class="search-result-path">{{ result.path }}</span>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.search {
  position: relative;
}

.search-results {
  position: absolute;
  top: calc(100% + 4px);
  left: 0;
  right: 0;
  z-index: 20;
  margin: 0;
  padding: 4px;
  list-style: none;
  max-height: 320px;
  overflow: auto;
  background: var(--panel);
  border: 1px solid var(--border);
  border-radius: 6px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.12);
}

.search-state {
  padding: 8px 10px;
  font-size: 13px;
  color: var(--text-muted);
}

.search-result {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 6px 10px;
  border-radius: 4px;
  cursor: pointer;
}

.search-result:hover {
  background: var(--row-hover);
}

.search-result-name {
  font-size: 13px;
  color: var(--text);
}

.search-result-path {
  font-size: 11px;
  color: var(--text-muted);
}
</style>

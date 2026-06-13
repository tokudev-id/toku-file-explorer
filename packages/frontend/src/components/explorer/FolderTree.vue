<script setup lang="ts">
import { computed, inject, onBeforeUnmount, onMounted, ref } from "vue";
import { FolderTreeKey } from "@/composables/tree-key";
import FolderRow from "./FolderRow.vue";

const ROW_HEIGHT = 28;
const OVERSCAN = 8;

const injected = inject(FolderTreeKey);
if (!injected) throw new Error("FolderTree requires the tree to be provided");
const tree = injected;

const viewport = ref<HTMLElement | null>(null);
const scrollTop = ref(0);
const viewportHeight = ref(0);

let observer: ResizeObserver | null = null;

onMounted(() => {
  const el = viewport.value;
  if (!el) return;
  viewportHeight.value = el.clientHeight;
  observer = new ResizeObserver(() => {
    viewportHeight.value = el.clientHeight;
  });
  observer.observe(el);
});

onBeforeUnmount(() => observer?.disconnect());

function onScroll(event: Event): void {
  scrollTop.value = (event.target as HTMLElement).scrollTop;
}

const rows = computed(() => tree.visibleRows.value);
const totalHeight = computed(() => rows.value.length * ROW_HEIGHT);

const startIndex = computed(() => Math.max(0, Math.floor(scrollTop.value / ROW_HEIGHT) - OVERSCAN));

const endIndex = computed(() => {
  const visibleCount = Math.ceil(viewportHeight.value / ROW_HEIGHT) + OVERSCAN * 2;
  return Math.min(rows.value.length, startIndex.value + visibleCount);
});

const windowRows = computed(() => rows.value.slice(startIndex.value, endIndex.value));
const offsetY = computed(() => startIndex.value * ROW_HEIGHT);
</script>

<template>
  <div class="folder-tree">
    <div class="tree-toolbar">
      <span class="tree-toolbar-count">{{ rows.length }} shown</span>
      <div class="tree-toolbar-actions">
        <button type="button" class="tree-action" @click="tree.expandAll()">Expand all</button>
        <button type="button" class="tree-action" @click="tree.collapseAll()">Collapse all</button>
      </div>
    </div>

    <div ref="viewport" class="tree-viewport" @scroll="onScroll">
      <p v-if="tree.loading.value && !tree.isReady.value" class="tree-state">Loading folders</p>
      <p v-else-if="tree.error.value && !tree.isReady.value" class="tree-state tree-state--error">
        {{ tree.error.value }}
      </p>
      <p v-else-if="!tree.isReady.value" class="tree-state">No folders</p>

      <div v-else class="tree-spacer" :style="{ height: `${totalHeight}px` }" role="tree">
        <div class="tree-window" :style="{ transform: `translateY(${offsetY}px)` }">
          <FolderRow v-for="row in windowRows" :key="row.id" :id="row.id" :depth="row.depth" />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.folder-tree {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.tree-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 10px;
  border-bottom: 1px solid var(--border);
  font-size: 12px;
  color: var(--text-muted);
}

.tree-toolbar-actions {
  display: flex;
  gap: 4px;
}

.tree-action {
  border: none;
  background: transparent;
  color: var(--accent);
  cursor: pointer;
  font-size: 12px;
  padding: 2px 6px;
  border-radius: 4px;
}

.tree-action:hover {
  background: var(--row-hover);
}

.tree-viewport {
  flex: 1;
  overflow: auto;
  padding: 6px;
  min-height: 0;
}

.tree-spacer {
  position: relative;
}

.tree-window {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  will-change: transform;
}

.tree-state {
  padding: 12px 8px;
  color: var(--text-muted);
  font-size: 13px;
}

.tree-state--error {
  color: var(--danger);
}
</style>

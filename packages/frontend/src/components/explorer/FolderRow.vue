<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { FolderTreeKey } from "@/composables/tree-key";
import {
  ExplorerContextKey,
  readDragPayload,
  writeDragPayload,
} from "@/composables/explorer-context";
import AppIcon from "@/components/ui/AppIcon.vue";

const props = defineProps<{ id: number; depth: number }>();

const injected = inject(FolderTreeKey);
if (!injected) throw new Error("FolderRow must be used within a FolderTree");
const tree = injected;

const explorer = inject(ExplorerContextKey, null);

const node = computed(() => tree.getNode(props.id));
const isSelected = computed(() => tree.selectedId.value === props.id);
const indent = computed(() => `${props.depth * 16 + 8}px`);
const isDropTarget = ref(false);

function onSelect(): void {
  tree.select(props.id);
}

function onToggle(): void {
  tree.toggle(props.id);
}

function onContextMenu(event: MouseEvent): void {
  const folder = node.value?.folder;
  if (!folder || !explorer) return;
  event.preventDefault();
  explorer.openMenu(
    { kind: "folder", id: folder.id, name: folder.name, parentId: folder.parentId },
    event,
  );
}

function onDragStart(event: DragEvent): void {
  writeDragPayload(event, { kind: "folder", id: props.id });
}

function onDrop(event: DragEvent): void {
  isDropTarget.value = false;
  if (!explorer) return;
  const payload = readDragPayload(event);
  if (payload) {
    event.preventDefault();
    explorer.handleDrop(props.id, payload);
  }
}
</script>

<template>
  <div
    v-if="node"
    class="tree-row"
    :class="{ 'is-selected': isSelected, 'is-drop-target': isDropTarget }"
    :style="{ paddingLeft: indent }"
    role="treeitem"
    :aria-expanded="node.folder.hasChildren ? node.expanded : undefined"
    data-testid="tree-row"
    draggable="true"
    @click="onSelect"
    @contextmenu="onContextMenu"
    @dragstart="onDragStart"
    @dragover.prevent="isDropTarget = true"
    @dragleave="isDropTarget = false"
    @drop="onDrop"
  >
    <button
      v-if="node.folder.hasChildren"
      class="tree-toggle"
      :class="{ 'is-open': node.expanded }"
      type="button"
      :aria-label="node.expanded ? 'Collapse' : 'Expand'"
      data-testid="tree-toggle"
      @click.stop="onToggle"
    >
      <AppIcon name="chevron" :size="14" />
    </button>
    <span v-else class="tree-toggle tree-toggle--placeholder" />

    <span class="tree-icon">
      <AppIcon
        :name="node.expanded && node.folder.hasChildren ? 'folder-open' : 'folder'"
        :size="16"
      />
    </span>
    <span class="tree-label">{{ node.folder.name }}</span>
  </div>
</template>

<style scoped>
.tree-row {
  display: flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding-right: 8px;
  cursor: pointer;
  user-select: none;
  color: var(--text);
  border-radius: 4px;
}

.tree-row:hover {
  background: var(--row-hover);
}

.tree-row.is-selected {
  background: var(--row-selected);
  color: var(--row-selected-text);
}

.tree-row.is-drop-target {
  outline: 2px dashed var(--accent);
  outline-offset: -2px;
}

.tree-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: none;
  background: transparent;
  color: inherit;
  cursor: pointer;
  flex: none;
}

.tree-toggle :deep(svg) {
  transition: transform 0.12s ease;
}

.tree-toggle.is-open :deep(svg) {
  transform: rotate(90deg);
}

.tree-toggle--placeholder {
  cursor: default;
}

.tree-icon {
  display: inline-flex;
  color: var(--folder-icon);
  flex: none;
}

.tree-label {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>

<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { NButton, NInput } from "naive-ui";
import type { FileDto, FolderContentsDto, FolderDto } from "@toku/shared";
import AppIcon from "@/components/ui/AppIcon.vue";
import Breadcrumb, { type Crumb } from "./Breadcrumb.vue";
import { formatBytes } from "@/utils/format";
import {
  ExplorerContextKey,
  readDragPayload,
  writeDragPayload,
} from "@/composables/explorer-context";

interface SelectableItem {
  key: string;
  kind: "folder" | "file";
  id: number;
  name: string;
  parentId: number;
  size: number;
  createdAt: number;
  folder?: FolderDto;
  file?: FileDto;
}

export interface BulkTarget {
  kind: "folder" | "file";
  id: number;
  name: string;
}

type SortKey = "name" | "size" | "date";
type ViewMode = "grid" | "list";

const props = defineProps<{
  contents: FolderContentsDto | null;
  loading: boolean;
  error: string | null;
  canPaste?: boolean;
  path?: Crumb[];
  hasMoreFolders?: boolean;
  hasMoreFiles?: boolean;
}>();

const emit = defineEmits<{
  openFolder: [folder: FolderDto];
  navigate: [id: number];
  newFolder: [];
  upload: [files: File[]];
  paste: [];
  viewFile: [file: FileDto];
  deleteSelected: [targets: BulkTarget[]];
  copySelected: [targets: BulkTarget[]];
  cutSelected: [targets: BulkTarget[]];
  loadMoreFolders: [];
  loadMoreFiles: [];
}>();

const explorer = inject(ExplorerContextKey, null);
const fileInput = ref<HTMLInputElement | null>(null);
const dropTargetId = ref<number | null>(null);

const sortKey = ref<SortKey>("name");
const sortAsc = ref(true);
const viewMode = ref<ViewMode>("grid");
const filterText = ref("");

const selected = ref<Set<string>>(new Set());
let anchorIndex = -1;

const folderItems = computed<SelectableItem[]>(() =>
  (props.contents?.folders ?? []).map((folder) => ({
    key: `folder:${folder.id}`,
    kind: "folder" as const,
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId ?? -1,
    size: 0,
    createdAt: 0,
    folder,
  })),
);

const fileItems = computed<SelectableItem[]>(() =>
  (props.contents?.files ?? []).map((file) => ({
    key: `file:${file.id}`,
    kind: "file" as const,
    id: file.id,
    name: file.name,
    parentId: file.folderId,
    size: file.sizeBytes,
    createdAt: Date.parse(file.createdAt) || 0,
    file,
  })),
);

function matchesFilter(item: SelectableItem): boolean {
  const term = filterText.value.trim().toLowerCase();
  return term.length === 0 || item.name.toLowerCase().includes(term);
}

function sortItems(items: SelectableItem[]): SelectableItem[] {
  const dir = sortAsc.value ? 1 : -1;
  return [...items].sort((a, b) => {
    let result: number;
    if (sortKey.value === "size") result = a.size - b.size;
    else if (sortKey.value === "date") result = a.createdAt - b.createdAt;
    else result = a.name.localeCompare(b.name);
    return result * dir;
  });
}

// Folders always come before files; each group is sorted and filtered.
const orderedItems = computed<SelectableItem[]>(() => [
  ...sortItems(folderItems.value.filter(matchesFilter)),
  ...sortItems(fileItems.value.filter(matchesFilter)),
]);

const totalSize = computed(() =>
  fileItems.value.filter(matchesFilter).reduce((sum, item) => sum + item.size, 0),
);

const isEmpty = computed(() => props.contents !== null && orderedItems.value.length === 0);

const selectedTargets = computed<BulkTarget[]>(() =>
  orderedItems.value
    .filter((item) => selected.value.has(item.key))
    .map(({ kind, id, name }) => ({ kind, id, name })),
);

// Selection belongs to one folder; clear it only when the open folder changes
// (not when more items are appended via "load more").
watch(
  () => props.contents?.folder.id,
  () => {
    selected.value = new Set();
    anchorIndex = -1;
  },
);

function isSelected(key: string): boolean {
  return selected.value.has(key);
}

function setSort(key: SortKey): void {
  if (sortKey.value === key) sortAsc.value = !sortAsc.value;
  else {
    sortKey.value = key;
    sortAsc.value = true;
  }
}

function onItemClick(index: number, event: MouseEvent): void {
  const item = orderedItems.value[index];
  if (!item) return;
  if (event.metaKey || event.ctrlKey) {
    const next = new Set(selected.value);
    if (next.has(item.key)) next.delete(item.key);
    else next.add(item.key);
    selected.value = next;
    anchorIndex = index;
  } else if (event.shiftKey && anchorIndex >= 0) {
    const [start, end] = anchorIndex < index ? [anchorIndex, index] : [index, anchorIndex];
    const next = new Set<string>();
    for (let i = start; i <= end; i += 1) next.add(orderedItems.value[i]!.key);
    selected.value = next;
  } else {
    selected.value = new Set([item.key]);
    anchorIndex = index;
  }
}

function onItemOpen(item: SelectableItem): void {
  if (item.kind === "folder" && item.folder) emit("openFolder", item.folder);
  else if (item.kind === "file" && item.file) emit("viewFile", item.file);
}

function clearSelection(): void {
  selected.value = new Set();
  anchorIndex = -1;
}

function pickFiles(): void {
  fileInput.value?.click();
}

function onFilesChosen(event: Event): void {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  if (files.length > 0) emit("upload", files);
  input.value = "";
}

function onItemContext(event: MouseEvent, item: SelectableItem): void {
  if (!explorer) return;
  event.preventDefault();
  explorer.openMenu(
    { kind: item.kind, id: item.id, name: item.name, parentId: item.parentId },
    event,
  );
}

function onItemDragStart(event: DragEvent, item: SelectableItem): void {
  const dragged =
    selected.value.has(item.key) && selected.value.size > 1
      ? orderedItems.value.filter((i) => selected.value.has(i.key))
      : [item];
  writeDragPayload(
    event,
    dragged.map((i) => ({ kind: i.kind, id: i.id, fromParent: i.parentId })),
  );
}

function onItemDragOver(event: DragEvent, item: SelectableItem): void {
  if (item.kind !== "folder") return;
  event.preventDefault();
  dropTargetId.value = item.id;
}

function onItemDrop(event: DragEvent, item: SelectableItem): void {
  dropTargetId.value = null;
  if (item.kind !== "folder" || !explorer) return;
  const dragItems = readDragPayload(event);
  if (dragItems && !dragItems.some((d) => d.kind === "folder" && d.id === item.id)) {
    event.preventDefault();
    explorer.handleDrop(item.id, dragItems, event.altKey);
  }
}
</script>

<template>
  <section class="contents" aria-label="Folder contents">
    <header v-if="contents" class="contents-header">
      <AppIcon name="folder-open" :size="18" />
      <Breadcrumb
        v-if="path && path.length"
        :items="path"
        class="contents-breadcrumb"
        @navigate="emit('navigate', $event)"
      />
      <h2 v-else class="contents-title">{{ contents.folder.name }}</h2>
      <div class="contents-actions">
        <NButton size="tiny" data-testid="action-new-folder" @click="emit('newFolder')">
          New folder
        </NButton>
        <NButton size="tiny" data-testid="action-upload" @click="pickFiles">Upload</NButton>
        <NButton v-if="canPaste" size="tiny" data-testid="action-paste" @click="emit('paste')">
          Paste
        </NButton>
      </div>
      <input
        ref="fileInput"
        type="file"
        multiple
        class="hidden-input"
        data-testid="file-input"
        @change="onFilesChosen"
      />
    </header>

    <div v-if="contents" class="contents-controls">
      <div class="sort-group" role="group" aria-label="Sort by">
        <button
          v-for="key in ['name', 'size', 'date']"
          :key="key"
          type="button"
          class="sort-button"
          :class="{ 'is-active': sortKey === key }"
          :data-testid="`sort-${key}`"
          @click="setSort(key as SortKey)"
        >
          {{ key }}
          <span v-if="sortKey === key">{{ sortAsc ? "▲" : "▼" }}</span>
        </button>
      </div>

      <button
        type="button"
        class="view-toggle"
        data-testid="view-toggle"
        @click="viewMode = viewMode === 'grid' ? 'list' : 'grid'"
      >
        {{ viewMode === "grid" ? "List view" : "Grid view" }}
      </button>

      <div class="filter">
        <NInput
          v-model:value="filterText"
          size="tiny"
          clearable
          placeholder="Filter by name or type"
          data-testid="filter-input"
        />
      </div>

      <span class="contents-summary" data-testid="contents-summary">
        {{ folderItems.length }} folders, {{ fileItems.length }} files ·
        {{ formatBytes(totalSize) }}
      </span>
    </div>

    <div v-if="selectedTargets.length > 1" class="selection-bar" data-testid="selection-bar">
      <span>{{ selectedTargets.length }} selected</span>
      <NButton
        size="tiny"
        data-testid="copy-selected"
        @click="emit('copySelected', selectedTargets)"
      >
        Copy
      </NButton>
      <NButton size="tiny" data-testid="cut-selected" @click="emit('cutSelected', selectedTargets)">
        Cut
      </NButton>
      <NButton
        size="tiny"
        type="error"
        data-testid="delete-selected"
        @click="emit('deleteSelected', selectedTargets)"
      >
        Delete
      </NButton>
      <NButton size="tiny" data-testid="clear-selection" @click="clearSelection">Clear</NButton>
    </div>

    <div class="contents-body">
      <ul v-if="loading && !contents" class="item-grid" data-testid="skeleton" aria-hidden="true">
        <li v-for="n in 8" :key="n" class="item skeleton">
          <span class="skeleton-icon" />
          <span class="skeleton-line" />
        </li>
      </ul>

      <div v-else-if="error" class="contents-state contents-state--error">
        <AppIcon name="file" :size="28" />
        <p>{{ error }}</p>
      </div>

      <div v-else-if="!contents" class="contents-state">
        <AppIcon name="folder" :size="28" />
        <p>Select a folder to view its contents</p>
      </div>

      <div v-else-if="isEmpty" class="contents-state">
        <AppIcon name="folder-open" :size="28" />
        <p>{{ filterText ? "No items match your filter" : "This folder is empty" }}</p>
      </div>

      <ul v-else class="item-grid" :class="`item-grid--${viewMode}`">
        <li
          v-for="(item, index) in orderedItems"
          :key="item.key"
          class="item"
          :class="{
            'item--folder': item.kind === 'folder',
            'item--file': item.kind === 'file',
            'is-selected': isSelected(item.key),
            'is-drop-target': dropTargetId === item.id && item.kind === 'folder',
          }"
          :data-testid="item.kind === 'folder' ? 'content-folder' : 'content-file'"
          tabindex="0"
          draggable="true"
          @click="onItemClick(index, $event)"
          @dblclick="onItemOpen(item)"
          @keydown.enter="onItemOpen(item)"
          @contextmenu="onItemContext($event, item)"
          @dragstart="onItemDragStart($event, item)"
          @dragover="onItemDragOver($event, item)"
          @dragleave="dropTargetId = null"
          @drop="onItemDrop($event, item)"
        >
          <span class="item-icon" :class="`item-icon--${item.kind}`">
            <AppIcon :name="item.kind === 'folder' ? 'folder' : 'file'" :size="20" />
          </span>
          <span class="item-name">{{ item.name }}</span>
          <span v-if="item.file" class="item-meta">{{ formatBytes(item.file.sizeBytes) }}</span>
        </li>
      </ul>

      <div v-if="contents && (hasMoreFolders || hasMoreFiles)" class="load-more">
        <NButton
          v-if="hasMoreFolders"
          size="small"
          data-testid="load-more-folders"
          @click="emit('loadMoreFolders')"
        >
          Load more folders
        </NButton>
        <NButton
          v-if="hasMoreFiles"
          size="small"
          data-testid="load-more-files"
          @click="emit('loadMoreFiles')"
        >
          Load more files
        </NButton>
      </div>
    </div>
  </section>
</template>

<style scoped>
.contents {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.contents-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
  color: var(--folder-icon);
}

.contents-breadcrumb {
  min-width: 0;
}

.contents-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.contents-actions {
  margin-left: auto;
  display: flex;
  gap: 6px;
}

.hidden-input {
  display: none;
}

.contents-controls {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 8px 16px;
  border-bottom: 1px solid var(--border);
  flex-wrap: wrap;
}

.sort-group {
  display: flex;
  gap: 2px;
}

.sort-button,
.view-toggle {
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text-muted);
  border-radius: 4px;
  padding: 2px 8px;
  font-size: 12px;
  cursor: pointer;
  text-transform: capitalize;
}

.sort-button.is-active {
  color: var(--accent);
  border-color: var(--accent);
}

.filter {
  width: 200px;
}

.contents-summary {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-muted);
}

.selection-bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 16px;
  background: var(--row-selected);
  color: var(--row-selected-text);
  font-size: 13px;
}

.contents-body {
  flex: 1;
  overflow: auto;
  padding: 12px 16px;
}

.contents-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding-top: 48px;
  color: var(--text-muted);
  font-size: 13px;
}

.contents-state--error {
  color: var(--danger);
}

.item-grid {
  list-style: none;
  margin: 0;
  padding: 0;
  display: grid;
  gap: 4px;
}

.item-grid--grid {
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
}

.item-grid--list {
  grid-template-columns: 1fr;
}

.item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 10px;
  border-radius: 6px;
  color: var(--text);
  cursor: pointer;
  user-select: none;
}

.item:hover,
.item:focus-visible {
  background: var(--row-hover);
  outline: none;
}

.item.is-selected {
  background: var(--row-selected);
  color: var(--row-selected-text);
}

.item.is-drop-target {
  outline: 2px dashed var(--accent);
  outline-offset: -2px;
}

.item-icon--folder {
  color: var(--folder-icon);
  display: inline-flex;
}

.item-icon--file {
  color: var(--text-muted);
  display: inline-flex;
}

.item-name {
  flex: 1;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-meta {
  font-size: 12px;
  color: var(--text-muted);
}

.skeleton {
  cursor: default;
}

.skeleton-icon,
.skeleton-line {
  background: linear-gradient(90deg, var(--row-hover), var(--border), var(--row-hover));
  background-size: 200% 100%;
  animation: shimmer 1.2s infinite;
  border-radius: 4px;
}

.skeleton-icon {
  width: 20px;
  height: 20px;
  flex: none;
}

.skeleton-line {
  height: 12px;
  flex: 1;
}

@keyframes shimmer {
  to {
    background-position: -200% 0;
  }
}

.load-more {
  display: flex;
  justify-content: center;
  gap: 8px;
  padding: 16px;
}
</style>

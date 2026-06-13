<script setup lang="ts">
import { computed, inject, ref, watch } from "vue";
import { NButton } from "naive-ui";
import type { FileDto, FolderContentsDto, FolderDto } from "@infokes/shared";
import AppIcon from "@/components/ui/AppIcon.vue";
import Breadcrumb, { type Crumb } from "./Breadcrumb.vue";
import { formatBytes } from "@/utils/format";
import { ExplorerContextKey, writeDragPayload } from "@/composables/explorer-context";

interface SelectableItem {
  key: string;
  kind: "folder" | "file";
  id: number;
  name: string;
  parentId: number;
  folder?: FolderDto;
  file?: FileDto;
}

export interface BulkTarget {
  kind: "folder" | "file";
  id: number;
  name: string;
}

const props = defineProps<{
  contents: FolderContentsDto | null;
  loading: boolean;
  error: string | null;
  canPaste?: boolean;
  path?: Crumb[];
}>();

const emit = defineEmits<{
  openFolder: [folder: FolderDto];
  navigate: [id: number];
  newFolder: [];
  upload: [files: File[]];
  paste: [];
  download: [file: FileDto];
  deleteSelected: [targets: BulkTarget[]];
}>();

const explorer = inject(ExplorerContextKey, null);
const fileInput = ref<HTMLInputElement | null>(null);

const selected = ref<Set<string>>(new Set());
let anchorIndex = -1;

const orderedItems = computed<SelectableItem[]>(() => {
  if (!props.contents) return [];
  const folders = props.contents.folders.map((folder) => ({
    key: `folder:${folder.id}`,
    kind: "folder" as const,
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId ?? -1,
    folder,
  }));
  const files = props.contents.files.map((file) => ({
    key: `file:${file.id}`,
    kind: "file" as const,
    id: file.id,
    name: file.name,
    parentId: file.folderId,
    file,
  }));
  return [...folders, ...files];
});

const isEmpty = computed(() => props.contents !== null && orderedItems.value.length === 0);

const selectedTargets = computed<BulkTarget[]>(() =>
  orderedItems.value
    .filter((item) => selected.value.has(item.key))
    .map(({ kind, id, name }) => ({ kind, id, name })),
);

// Selection is per-folder; clear it whenever the open folder changes.
watch(
  () => props.contents,
  () => {
    selected.value = new Set();
    anchorIndex = -1;
  },
);

function isSelected(key: string): boolean {
  return selected.value.has(key);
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
  else if (item.kind === "file" && item.file) emit("download", item.file);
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
  writeDragPayload(event, { kind: item.kind, id: item.id });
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

    <div v-if="selectedTargets.length > 1" class="selection-bar" data-testid="selection-bar">
      <span>{{ selectedTargets.length }} selected</span>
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
      <p v-if="loading" class="contents-state">Loading</p>
      <p v-else-if="error" class="contents-state contents-state--error">{{ error }}</p>
      <p v-else-if="!contents" class="contents-state">Select a folder to view its contents</p>
      <p v-else-if="isEmpty" class="contents-state">This folder is empty</p>

      <ul v-else class="item-grid">
        <li
          v-for="(item, index) in orderedItems"
          :key="item.key"
          class="item"
          :class="{
            'item--folder': item.kind === 'folder',
            'item--file': item.kind === 'file',
            'is-selected': isSelected(item.key),
          }"
          :data-testid="item.kind === 'folder' ? 'content-folder' : 'content-file'"
          tabindex="0"
          draggable="true"
          @click="onItemClick(index, $event)"
          @dblclick="onItemOpen(item)"
          @keydown.enter="onItemOpen(item)"
          @contextmenu="onItemContext($event, item)"
          @dragstart="onItemDragStart($event, item)"
        >
          <span class="item-icon" :class="`item-icon--${item.kind}`">
            <AppIcon :name="item.kind === 'folder' ? 'folder' : 'file'" :size="20" />
          </span>
          <span class="item-name">{{ item.name }}</span>
          <span v-if="item.file" class="item-meta">{{ formatBytes(item.file.sizeBytes) }}</span>
        </li>
      </ul>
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
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: 4px;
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
</style>

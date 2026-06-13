<script setup lang="ts">
import { computed, inject, ref } from "vue";
import { NButton } from "naive-ui";
import type { FileDto, FolderContentsDto, FolderDto } from "@infokes/shared";
import AppIcon from "@/components/ui/AppIcon.vue";
import { formatBytes } from "@/utils/format";
import { ExplorerContextKey, writeDragPayload } from "@/composables/explorer-context";

const props = defineProps<{
  contents: FolderContentsDto | null;
  loading: boolean;
  error: string | null;
  canPaste?: boolean;
}>();

const emit = defineEmits<{
  openFolder: [folder: FolderDto];
  newFolder: [];
  upload: [files: File[]];
  paste: [];
  download: [file: FileDto];
}>();

const explorer = inject(ExplorerContextKey, null);
const fileInput = ref<HTMLInputElement | null>(null);

const isEmpty = computed(
  () =>
    props.contents !== null &&
    props.contents.folders.length === 0 &&
    props.contents.files.length === 0,
);

function pickFiles(): void {
  fileInput.value?.click();
}

function onFilesChosen(event: Event): void {
  const input = event.target as HTMLInputElement;
  const files = Array.from(input.files ?? []);
  if (files.length > 0) emit("upload", files);
  input.value = "";
}

function onFolderContext(event: MouseEvent, folder: FolderDto): void {
  if (!explorer) return;
  event.preventDefault();
  explorer.openMenu(
    { kind: "folder", id: folder.id, name: folder.name, parentId: folder.parentId },
    event,
  );
}

function onFileContext(event: MouseEvent, file: FileDto): void {
  if (!explorer) return;
  event.preventDefault();
  explorer.openMenu({ kind: "file", id: file.id, name: file.name, parentId: file.folderId }, event);
}

function onFolderDragStart(event: DragEvent, folder: FolderDto): void {
  writeDragPayload(event, { kind: "folder", id: folder.id });
}

function onFileDragStart(event: DragEvent, file: FileDto): void {
  writeDragPayload(event, { kind: "file", id: file.id });
}
</script>

<template>
  <section class="contents" aria-label="Folder contents">
    <header v-if="contents" class="contents-header">
      <AppIcon name="folder-open" :size="18" />
      <h2 class="contents-title">{{ contents.folder.name }}</h2>
      <span class="contents-count">
        {{ contents.folders.length }} folders, {{ contents.files.length }} files
      </span>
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

    <div class="contents-body">
      <p v-if="loading" class="contents-state">Loading</p>
      <p v-else-if="error" class="contents-state contents-state--error">{{ error }}</p>
      <p v-else-if="!contents" class="contents-state">Select a folder to view its contents</p>
      <p v-else-if="isEmpty" class="contents-state">This folder is empty</p>

      <ul v-else class="item-grid">
        <li
          v-for="folder in contents.folders"
          :key="`folder-${folder.id}`"
          class="item item--folder"
          data-testid="content-folder"
          tabindex="0"
          draggable="true"
          @click="emit('openFolder', folder)"
          @keydown.enter="emit('openFolder', folder)"
          @contextmenu="onFolderContext($event, folder)"
          @dragstart="onFolderDragStart($event, folder)"
        >
          <span class="item-icon item-icon--folder"><AppIcon name="folder" :size="20" /></span>
          <span class="item-name">{{ folder.name }}</span>
        </li>

        <li
          v-for="file in contents.files"
          :key="`file-${file.id}`"
          class="item item--file"
          data-testid="content-file"
          draggable="true"
          @dblclick="emit('download', file)"
          @contextmenu="onFileContext($event, file)"
          @dragstart="onFileDragStart($event, file)"
        >
          <span class="item-icon item-icon--file"><AppIcon name="file" :size="20" /></span>
          <span class="item-name">{{ file.name }}</span>
          <span class="item-meta">{{ formatBytes(file.sizeBytes) }}</span>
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

.contents-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}

.contents-count {
  font-size: 12px;
  color: var(--text-muted);
}

.contents-actions {
  margin-left: auto;
  display: flex;
  gap: 6px;
}

.hidden-input {
  display: none;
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
}

.item--folder {
  cursor: pointer;
}

.item--folder:hover,
.item--folder:focus-visible {
  background: var(--row-hover);
  outline: none;
}

.item--file {
  cursor: default;
}

.item--file:hover {
  background: var(--row-hover);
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

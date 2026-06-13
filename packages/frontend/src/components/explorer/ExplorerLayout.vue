<script setup lang="ts">
import { computed, onMounted, provide, reactive } from "vue";
import { NDropdown, useMessage, type DropdownOption } from "naive-ui";
import type { FileDto, FolderDto, FolderSearchResultDto } from "@infokes/shared";
import { useFolderTree } from "@/composables/use-folder-tree";
import { useFolderContents } from "@/composables/use-folder-contents";
import { useFolderSearch } from "@/composables/use-folder-search";
import { useClipboard } from "@/composables/use-clipboard";
import { useExplorerActions } from "@/composables/use-explorer-actions";
import { FolderTreeKey } from "@/composables/tree-key";
import {
  ExplorerContextKey,
  type ContextTarget,
  type DragPayload,
} from "@/composables/explorer-context";
import FolderTree from "./FolderTree.vue";
import ContentsPanel from "./ContentsPanel.vue";
import SearchBar from "./SearchBar.vue";
import NameModal from "@/components/ui/NameModal.vue";

const tree = useFolderTree();
provide(FolderTreeKey, tree);

const contents = useFolderContents(tree.selectedId);
const search = useFolderSearch();
const clipboard = useClipboard();
const message = useMessage();

const actions = useExplorerActions({
  tree,
  refreshContents: () => contents.refresh(),
  clipboard,
  notify: (type, text) => message[type](text),
});

onMounted(() => {
  void tree.loadTree();
});

// --- name prompt modal (create / rename) -----------------------------------
type ModalMode = "new-folder" | "rename-folder" | "rename-file";
const modal = reactive<{
  show: boolean;
  mode: ModalMode;
  title: string;
  initial: string;
  targetId: number | null;
}>({ show: false, mode: "new-folder", title: "", initial: "", targetId: null });

function openModal(mode: ModalMode, title: string, targetId: number | null, initial = ""): void {
  modal.mode = mode;
  modal.title = title;
  modal.targetId = targetId;
  modal.initial = initial;
  modal.show = true;
}

function onModalSubmit(name: string): void {
  if (modal.mode === "new-folder") void actions.createFolder(modal.targetId, name);
  else if (modal.mode === "rename-folder" && modal.targetId !== null)
    void actions.renameFolder(modal.targetId, name);
  else if (modal.mode === "rename-file" && modal.targetId !== null)
    void actions.renameFile(modal.targetId, name);
}

// --- right-click context menu ----------------------------------------------
const menu = reactive<{ show: boolean; x: number; y: number; target: ContextTarget | null }>({
  show: false,
  x: 0,
  y: 0,
  target: null,
});

const menuOptions = computed<DropdownOption[]>(() => {
  const target = menu.target;
  if (!target) return [];
  if (target.kind === "folder") {
    const options: DropdownOption[] = [
      { label: "Open", key: "open" },
      { label: "New subfolder", key: "new-subfolder" },
      { label: "Rename", key: "rename" },
      { label: "Copy", key: "copy" },
      { label: "Cut", key: "cut" },
    ];
    if (clipboard.hasEntry.value) options.push({ label: "Paste into", key: "paste" });
    options.push({ type: "divider", key: "d" }, { label: "Delete", key: "delete" });
    return options;
  }
  return [
    { label: "Download", key: "download" },
    { label: "Rename", key: "rename" },
    { label: "Copy", key: "copy" },
    { label: "Cut", key: "cut" },
    { type: "divider", key: "d" },
    { label: "Delete", key: "delete" },
  ];
});

function onMenuSelect(key: string): void {
  const target = menu.target;
  menu.show = false;
  if (!target) return;

  switch (key) {
    case "open":
      tree.select(target.id);
      break;
    case "new-subfolder":
      openModal("new-folder", "New folder", target.id);
      break;
    case "rename":
      openModal(
        target.kind === "folder" ? "rename-folder" : "rename-file",
        "Rename",
        target.id,
        target.name,
      );
      break;
    case "copy":
      clipboard.copy(target.kind, target.id, target.name);
      message.info(`Copied "${target.name}"`);
      break;
    case "cut":
      clipboard.cut(target.kind, target.id, target.name);
      message.info(`Cut "${target.name}"`);
      break;
    case "paste":
      void actions.paste(target.id);
      break;
    case "download":
      actions.download(target.id);
      break;
    case "delete":
      confirmDelete(target);
      break;
  }
}

function confirmDelete(target: ContextTarget): void {
  const ok = window.confirm(`Delete "${target.name}"? This cannot be undone.`);
  if (!ok) return;
  if (target.kind === "folder") void actions.deleteFolder(target.id);
  else void actions.deleteFile(target.id);
}

provide(ExplorerContextKey, {
  openMenu(target: ContextTarget, event: MouseEvent) {
    menu.target = target;
    menu.x = event.clientX;
    menu.y = event.clientY;
    menu.show = true;
  },
  handleDrop(targetFolderId: number, payload: DragPayload) {
    if (payload.kind === "folder") {
      if (payload.id !== targetFolderId) void actions.moveFolder(payload.id, targetFolderId);
    } else {
      void actions.moveFile(payload.id, targetFolderId);
    }
  },
});

// --- breadcrumb (derived from the in-memory tree, no extra request) --------
const breadcrumb = computed(() => {
  const crumbs: Array<{ id: number; name: string }> = [];
  let id: number | null = tree.selectedId.value;
  while (id !== null) {
    const node = tree.getNode(id);
    if (!node) break;
    crumbs.unshift({ id: node.folder.id, name: node.folder.name });
    id = node.folder.parentId;
  }
  return crumbs;
});

function onBreadcrumbNavigate(id: number): void {
  tree.select(id);
}

function onDeleteSelected(
  targets: Array<{ kind: "folder" | "file"; id: number; name: string }>,
): void {
  if (targets.length === 0) return;
  const label = targets.length === 1 ? `"${targets[0]!.name}"` : `${targets.length} items`;
  if (!window.confirm(`Delete ${label}? This cannot be undone.`)) return;
  void actions.deleteMany(targets);
}

// --- panel + search handlers -----------------------------------------------
function onOpenFolder(folder: FolderDto): void {
  if (folder.parentId !== null) tree.expand(folder.parentId);
  tree.select(folder.id);
}

function onSearchSelect(result: FolderSearchResultDto): void {
  tree.reveal(result.ancestorIds, result.folder);
  search.clear();
}

function onToolbarNewFolder(): void {
  openModal("new-folder", "New folder", tree.selectedId.value);
}

function onUpload(files: File[]): void {
  if (tree.selectedId.value !== null) void actions.uploadFiles(tree.selectedId.value, files);
}

function onPaste(): void {
  if (tree.selectedId.value !== null) void actions.paste(tree.selectedId.value);
}

function onDownload(file: FileDto): void {
  actions.download(file.id);
}
</script>

<template>
  <div class="explorer">
    <header class="explorer-header">
      <h1 class="explorer-brand">Infokes Explorer</h1>
      <div class="explorer-search">
        <SearchBar
          v-model="search.query.value"
          :results="search.results.value"
          :loading="search.loading.value"
          @select="onSearchSelect"
        />
      </div>
    </header>

    <div class="explorer-body">
      <aside class="explorer-pane explorer-pane--left">
        <FolderTree />
      </aside>
      <main class="explorer-pane explorer-pane--right">
        <ContentsPanel
          :contents="contents.contents.value"
          :loading="contents.loading.value"
          :error="contents.error.value"
          :can-paste="clipboard.hasEntry.value"
          :path="breadcrumb"
          @open-folder="onOpenFolder"
          @navigate="onBreadcrumbNavigate"
          @new-folder="onToolbarNewFolder"
          @upload="onUpload"
          @paste="onPaste"
          @download="onDownload"
          @delete-selected="onDeleteSelected"
        />
      </main>
    </div>

    <NDropdown
      trigger="manual"
      placement="bottom-start"
      :show="menu.show"
      :options="menuOptions"
      :x="menu.x"
      :y="menu.y"
      @select="onMenuSelect"
      @clickoutside="menu.show = false"
    />

    <NameModal
      v-model:show="modal.show"
      :title="modal.title"
      :initial="modal.initial"
      placeholder="Name"
      confirm-text="Save"
      @submit="onModalSubmit"
    />
  </div>
</template>

<style scoped>
.explorer {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: var(--bg);
  color: var(--text);
}

.explorer-header {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 10px 16px;
  border-bottom: 1px solid var(--border);
  background: var(--panel);
}

.explorer-brand {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
}

.explorer-search {
  margin-left: auto;
  width: 280px;
}

.explorer-body {
  flex: 1;
  display: flex;
  min-height: 0;
}

.explorer-pane {
  min-height: 0;
}

.explorer-pane--left {
  width: 320px;
  flex: none;
  border-right: 1px solid var(--border);
  background: var(--panel);
}

.explorer-pane--right {
  flex: 1;
  background: var(--bg);
}
</style>

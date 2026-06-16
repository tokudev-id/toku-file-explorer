<script setup lang="ts">
import { computed, inject, onMounted, provide, reactive } from "vue";
import { NButton, NDropdown, useMessage, type DropdownOption } from "naive-ui";
import type { FileDto, FolderDto, FolderSearchResultDto } from "@toku/shared";
import { useFolderTree } from "@/composables/use-folder-tree";
import { useFolderContents } from "@/composables/use-folder-contents";
import { useFolderSearch } from "@/composables/use-folder-search";
import { useClipboard } from "@/composables/use-clipboard";
import { useExplorerActions } from "@/composables/use-explorer-actions";
import { FolderTreeKey } from "@/composables/tree-key";
import { ThemeKey } from "@/composables/theme";
import {
  ExplorerContextKey,
  type ContextTarget,
  type DragItem,
} from "@/composables/explorer-context";
import FolderTree from "./FolderTree.vue";
import ContentsPanel, { type BulkTarget } from "./ContentsPanel.vue";
import SearchBar from "./SearchBar.vue";
import NameModal from "@/components/ui/NameModal.vue";
import FileViewer from "@/components/ui/FileViewer.vue";
import ConfirmDialog from "@/components/ui/ConfirmDialog.vue";
import UndoBar from "@/components/ui/UndoBar.vue";

const tree = useFolderTree();
provide(FolderTreeKey, tree);

const contents = useFolderContents(tree.selectedId);
const search = useFolderSearch();
const clipboard = useClipboard();
const message = useMessage();
const theme = inject(ThemeKey, null);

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
  Object.assign(modal, { mode, title, targetId, initial, show: true });
}

function onModalSubmit(name: string): void {
  if (modal.mode === "new-folder") void actions.createFolder(modal.targetId, name);
  else if (modal.targetId === null) return;
  else if (modal.mode === "rename-folder") void actions.renameFolder(modal.targetId, name);
  else void actions.renameFile(modal.targetId, name);
}

// --- confirm dialog ---------------------------------------------------------
const confirm = reactive<{
  show: boolean;
  title: string;
  message: string;
  action: (() => void) | null;
}>({ show: false, title: "", message: "", action: null });

function askConfirm(title: string, msg: string, action: () => void): void {
  Object.assign(confirm, { show: true, title, message: msg, action });
}

function onConfirm(): void {
  confirm.action?.();
}

// --- undo snackbar ----------------------------------------------------------
const undo = reactive<{ show: boolean; message: string; action: (() => void) | null }>({
  show: false,
  message: "",
  action: null,
});
let undoTimer: ReturnType<typeof setTimeout> | null = null;

function showUndo(msg: string, action: () => void): void {
  undo.show = true;
  undo.message = msg;
  undo.action = action;
  if (undoTimer) clearTimeout(undoTimer);
  undoTimer = setTimeout(() => (undo.show = false), 7000);
}

function onUndo(): void {
  undo.action?.();
  undo.show = false;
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
  const options: DropdownOption[] =
    target.kind === "folder"
      ? [
          { label: "Open", key: "open" },
          { label: "New subfolder", key: "new-subfolder" },
          { label: "Rename", key: "rename" },
          { label: "Copy", key: "copy" },
          { label: "Cut", key: "cut" },
        ]
      : [
          { label: "Open", key: "open" },
          { label: "Download", key: "download" },
          { label: "Rename", key: "rename" },
          { label: "Copy", key: "copy" },
          { label: "Cut", key: "cut" },
        ];
  if (clipboard.hasEntry.value && target.kind === "folder") {
    options.push({ label: "Paste into", key: "paste" });
  }
  options.push({ type: "divider", key: "d" }, { label: "Delete", key: "delete" });
  return options;
});

function onMenuSelect(key: string): void {
  const target = menu.target;
  menu.show = false;
  if (!target) return;
  const one = [{ kind: target.kind, id: target.id, name: target.name }];

  switch (key) {
    case "open":
      if (target.kind === "folder") tree.select(target.id);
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
      clipboard.copy(one);
      message.info(`Copied "${target.name}"`);
      break;
    case "cut":
      clipboard.cut(one);
      message.info(`Cut "${target.name}"`);
      break;
    case "paste":
      void actions.paste(target.id);
      break;
    case "download":
      actions.download(target.id);
      break;
    case "delete":
      askConfirm("Delete", `Delete "${target.name}"? This cannot be undone.`, () =>
        actions.deleteMany(one),
      );
      break;
  }
}

provide(ExplorerContextKey, {
  openMenu(target: ContextTarget, event: MouseEvent) {
    Object.assign(menu, { target, x: event.clientX, y: event.clientY, show: true });
  },
  renameFolder(id: number, name: string) {
    void actions.renameFolder(id, name);
  },
  handleDrop(targetFolderId: number, items: DragItem[], copy: boolean) {
    const valid = items.filter((it) => !(it.kind === "folder" && it.id === targetFolderId));
    if (valid.length === 0) return;
    void actions.transfer(valid, targetFolderId, copy);
    if (!copy) {
      showUndo(`Moved ${valid.length} item${valid.length === 1 ? "" : "s"}`, () =>
        actions.transferBack(valid),
      );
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

function onDeleteSelected(targets: BulkTarget[]): void {
  if (targets.length === 0) return;
  const label = targets.length === 1 ? `"${targets[0]!.name}"` : `${targets.length} items`;
  askConfirm("Delete", `Delete ${label}? This cannot be undone.`, () =>
    actions.deleteMany(targets),
  );
}

function onCopySelected(targets: BulkTarget[]): void {
  clipboard.copy(targets);
  message.info(`Copied ${targets.length} items`);
}

function onCutSelected(targets: BulkTarget[]): void {
  clipboard.cut(targets);
  message.info(`Cut ${targets.length} items`);
}

// --- file viewer ------------------------------------------------------------
const viewer = reactive<{ show: boolean; file: FileDto | null }>({ show: false, file: null });

function onViewFile(file: FileDto): void {
  viewer.file = file;
  viewer.show = true;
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
</script>

<template>
  <div class="explorer">
    <header class="explorer-header">
      <h1 class="explorer-brand">Toku Explorer</h1>
      <div class="explorer-search">
        <SearchBar
          v-model="search.query.value"
          :results="search.results.value"
          :loading="search.loading.value"
          @select="onSearchSelect"
        />
      </div>
      <NButton
        v-if="theme"
        size="small"
        quaternary
        data-testid="theme-toggle"
        @click="theme.toggle()"
      >
        {{ theme.isDark.value ? "Light" : "Dark" }}
      </NButton>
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
          :has-more-folders="contents.hasMoreFolders.value"
          :has-more-files="contents.hasMoreFiles.value"
          @open-folder="onOpenFolder"
          @navigate="onBreadcrumbNavigate"
          @new-folder="onToolbarNewFolder"
          @upload="onUpload"
          @paste="onPaste"
          @view-file="onViewFile"
          @delete-selected="onDeleteSelected"
          @copy-selected="onCopySelected"
          @cut-selected="onCutSelected"
          @load-more-folders="contents.loadMoreFolders()"
          @load-more-files="contents.loadMoreFiles()"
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

    <FileViewer v-model:show="viewer.show" :file="viewer.file" />

    <ConfirmDialog
      v-model:show="confirm.show"
      :title="confirm.title"
      :message="confirm.message"
      @confirm="onConfirm"
    />

    <UndoBar
      :show="undo.show"
      :message="undo.message"
      @undo="onUndo"
      @dismiss="undo.show = false"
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

import { foldersApi } from "@/api/folders";
import { filesApi } from "@/api/files";
import { ApiError } from "@/api/client";
import type { FolderTree } from "./use-folder-tree";
import type { useClipboard } from "./use-clipboard";

export type Notify = (type: "success" | "error", message: string) => void;

interface Deps {
  tree: FolderTree;
  refreshContents: () => Promise<void>;
  clipboard: ReturnType<typeof useClipboard>;
  notify: Notify;
}

/**
 * High-level explorer operations. Each one calls the API, then refreshes the
 * tree and/or the open folder so the UI reflects the new state, and surfaces a
 * success or error message. Centralising this keeps the components declarative:
 * they raise intent, this decides what to reload.
 */
export function useExplorerActions({ tree, refreshContents, clipboard, notify }: Deps) {
  async function run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (cause) {
      notify("error", cause instanceof ApiError ? cause.message : "Something went wrong");
    }
  }

  const refreshTree = () => tree.reload();

  return {
    createFolder: (parentId: number | null, name: string) =>
      run(async () => {
        const folder = await foldersApi.create(parentId, name);
        await Promise.all([refreshTree(), refreshContents()]);
        notify("success", `Created folder "${folder.name}"`);
      }),

    renameFolder: (id: number, name: string) =>
      run(async () => {
        await foldersApi.rename(id, name);
        await Promise.all([refreshTree(), refreshContents()]);
        notify("success", "Folder renamed");
      }),

    deleteFolder: (id: number) =>
      run(async () => {
        await foldersApi.remove(id);
        if (tree.selectedId.value === id) tree.selectedId.value = null;
        await Promise.all([refreshTree(), refreshContents()]);
        notify("success", "Folder deleted");
      }),

    moveFolder: (id: number, targetParentId: number | null) =>
      run(async () => {
        await foldersApi.move(id, targetParentId);
        await Promise.all([refreshTree(), refreshContents()]);
        notify("success", "Folder moved");
      }),

    renameFile: (id: number, name: string) =>
      run(async () => {
        await filesApi.rename(id, name);
        await refreshContents();
        notify("success", "File renamed");
      }),

    deleteFile: (id: number) =>
      run(async () => {
        await filesApi.remove(id);
        await refreshContents();
        notify("success", "File deleted");
      }),

    deleteMany: (targets: Array<{ kind: "folder" | "file"; id: number }>) =>
      run(async () => {
        for (const target of targets) {
          if (target.kind === "folder") await foldersApi.remove(target.id);
          else await filesApi.remove(target.id);
        }
        await Promise.all([refreshTree(), refreshContents()]);
        notify("success", `Deleted ${targets.length} item${targets.length === 1 ? "" : "s"}`);
      }),

    moveFile: (id: number, targetFolderId: number) =>
      run(async () => {
        await filesApi.move(id, targetFolderId);
        await refreshContents();
        notify("success", "File moved");
      }),

    uploadFiles: (folderId: number, files: File[]) =>
      run(async () => {
        for (const file of files) {
          await filesApi.upload(folderId, file);
        }
        await refreshContents();
        notify("success", files.length === 1 ? "File uploaded" : `${files.length} files uploaded`);
      }),

    paste: (targetFolderId: number) =>
      run(async () => {
        const item = clipboard.entry.value;
        if (!item) return;
        if (item.kind === "folder") {
          if (item.mode === "copy") await foldersApi.copy(item.id, targetFolderId);
          else await foldersApi.move(item.id, targetFolderId);
        } else {
          if (item.mode === "copy") await filesApi.copy(item.id, targetFolderId);
          else await filesApi.move(item.id, targetFolderId);
        }
        if (item.mode === "cut") clipboard.clear();
        await Promise.all([refreshTree(), refreshContents()]);
        notify("success", item.mode === "copy" ? "Pasted copy" : "Moved here");
      }),

    download: (fileId: number) => {
      window.open(filesApi.downloadUrl(fileId), "_blank");
    },
  };
}

export type ExplorerActions = ReturnType<typeof useExplorerActions>;

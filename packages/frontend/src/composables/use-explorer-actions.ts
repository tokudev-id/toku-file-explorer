import { foldersApi } from "@/api/folders";
import { filesApi } from "@/api/files";
import { ApiError } from "@/api/client";
import type { FolderTree } from "./use-folder-tree";
import type { useClipboard } from "./use-clipboard";

export type Notify = (type: "success" | "error", message: string) => void;

/** An item to move or copy. `fromParent` records its origin so a move can be undone. */
export interface TransferItem {
  kind: "folder" | "file";
  id: number;
  fromParent: number | null;
}

interface Deps {
  tree: FolderTree;
  refreshContents: () => Promise<void>;
  clipboard: ReturnType<typeof useClipboard>;
  notify: Notify;
}

/**
 * High-level explorer operations. Each one calls the API, then refreshes the
 * tree and/or the open folder so the UI reflects the new state, and surfaces a
 * success or error message.
 */
export function useExplorerActions({ tree, refreshContents, clipboard, notify }: Deps) {
  async function run(action: () => Promise<void>): Promise<void> {
    try {
      await action();
    } catch (cause) {
      notify("error", cause instanceof ApiError ? cause.message : "Something went wrong");
    }
  }

  const refreshBoth = () => Promise.all([tree.reload(), refreshContents()]);

  async function transferItems(
    items: TransferItem[],
    targetFolderId: number,
    copy: boolean,
  ): Promise<void> {
    for (const item of items) {
      if (item.kind === "folder") {
        if (copy) await foldersApi.copy(item.id, targetFolderId);
        else await foldersApi.move(item.id, targetFolderId);
      } else if (copy) {
        await filesApi.copy(item.id, targetFolderId);
      } else {
        await filesApi.move(item.id, targetFolderId);
      }
    }
  }

  return {
    createFolder: (parentId: number | null, name: string) =>
      run(async () => {
        const folder = await foldersApi.create(parentId, name);
        await refreshBoth();
        notify("success", `Created folder "${folder.name}"`);
      }),

    renameFolder: (id: number, name: string) =>
      run(async () => {
        await foldersApi.rename(id, name);
        await refreshBoth();
        notify("success", "Folder renamed");
      }),

    renameFile: (id: number, name: string) =>
      run(async () => {
        await filesApi.rename(id, name);
        await refreshContents();
        notify("success", "File renamed");
      }),

    deleteMany: (targets: Array<{ kind: "folder" | "file"; id: number }>) =>
      run(async () => {
        for (const target of targets) {
          if (target.kind === "folder") await foldersApi.remove(target.id);
          else await filesApi.remove(target.id);
        }
        if (targets.some((t) => t.kind === "folder" && t.id === tree.selectedId.value)) {
          tree.selectedId.value = null;
        }
        await refreshBoth();
        notify("success", `Deleted ${targets.length} item${targets.length === 1 ? "" : "s"}`);
      }),

    uploadFiles: (folderId: number, files: File[]) =>
      run(async () => {
        for (const file of files) await filesApi.upload(folderId, file);
        await refreshContents();
        notify("success", files.length === 1 ? "File uploaded" : `${files.length} files uploaded`);
      }),

    transfer: (items: TransferItem[], targetFolderId: number, copy: boolean) =>
      run(async () => {
        await transferItems(items, targetFolderId, copy);
        await refreshBoth();
        notify(
          "success",
          `${copy ? "Copied" : "Moved"} ${items.length} item${items.length === 1 ? "" : "s"}`,
        );
      }),

    // Reverse a move: send each item back to where it came from.
    transferBack: (items: TransferItem[]) =>
      run(async () => {
        for (const item of items) {
          if (item.kind === "folder") await foldersApi.move(item.id, item.fromParent);
          else if (item.fromParent !== null) await filesApi.move(item.id, item.fromParent);
        }
        await refreshBoth();
        notify("success", "Move undone");
      }),

    paste: (targetFolderId: number) =>
      run(async () => {
        const items = clipboard.items.value;
        if (items.length === 0) return;
        const copy = clipboard.mode.value === "copy";
        await transferItems(
          items.map((item) => ({ ...item, fromParent: null })),
          targetFolderId,
          copy,
        );
        if (!copy) clipboard.clear();
        await refreshBoth();
        notify("success", copy ? "Pasted" : "Moved here");
      }),

    download: (fileId: number) => {
      window.open(filesApi.downloadUrl(fileId), "_blank");
    },
  };
}

export type ExplorerActions = ReturnType<typeof useExplorerActions>;

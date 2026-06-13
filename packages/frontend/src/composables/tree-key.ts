import type { InjectionKey } from "vue";
import type { FolderTree } from "./use-folder-tree";

/** Injection key so deeply nested tree nodes can reach the tree controller. */
export const FolderTreeKey: InjectionKey<FolderTree> = Symbol("FolderTree");

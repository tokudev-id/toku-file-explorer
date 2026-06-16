import type { InjectionKey } from "vue";

/** What a right-click acted on. `parentId` is the folder's parent, or for a
 * file, the folder that holds it. */
export interface ContextTarget {
  kind: "folder" | "file";
  id: number;
  name: string;
  parentId: number | null;
}

export interface DragItem {
  kind: "folder" | "file";
  id: number;
  /** The item's current parent, so a move can be undone. */
  fromParent: number | null;
}

/** Provided by the explorer so nested rows can raise context menus and drops
 * without each one wiring up the central handlers itself. */
export interface ExplorerContext {
  openMenu(target: ContextTarget, event: MouseEvent): void;
  /** Commit an inline rename of a folder from the tree. */
  renameFolder(id: number, name: string): void;
  /** Drop dragged items onto a folder. `copy` (held modifier) copies instead of moving. */
  handleDrop(targetFolderId: number, items: DragItem[], copy: boolean): void;
}

export const ExplorerContextKey: InjectionKey<ExplorerContext> = Symbol("ExplorerContext");

/** Serialise dragged items onto a drag event. */
export function writeDragPayload(event: DragEvent, items: DragItem[]): void {
  event.dataTransfer?.setData("application/json", JSON.stringify(items));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "copyMove";
}

/** Read dragged items back, returning null if the drag carried something else. */
export function readDragPayload(event: DragEvent): DragItem[] | null {
  const raw = event.dataTransfer?.getData("application/json");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DragItem[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : null;
  } catch {
    return null;
  }
}

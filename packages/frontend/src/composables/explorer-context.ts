import type { InjectionKey } from "vue";

/** What a right-click acted on. `parentId` is the folder's parent, or for a
 * file, the folder that holds it. */
export interface ContextTarget {
  kind: "folder" | "file";
  id: number;
  name: string;
  parentId: number | null;
}

export interface DragPayload {
  kind: "folder" | "file";
  id: number;
}

/** Provided by the explorer so nested rows can raise context menus and drops
 * without each one wiring up the central handlers itself. */
export interface ExplorerContext {
  openMenu(target: ContextTarget, event: MouseEvent): void;
  handleDrop(targetFolderId: number, payload: DragPayload): void;
}

export const ExplorerContextKey: InjectionKey<ExplorerContext> = Symbol("ExplorerContext");

/** Serialise a drag payload onto a drag event. */
export function writeDragPayload(event: DragEvent, payload: DragPayload): void {
  event.dataTransfer?.setData("application/json", JSON.stringify(payload));
  if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
}

/** Read a drag payload back, returning null if the drag carried something else. */
export function readDragPayload(event: DragEvent): DragPayload | null {
  const raw = event.dataTransfer?.getData("application/json");
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as DragPayload;
    return parsed.kind && typeof parsed.id === "number" ? parsed : null;
  } catch {
    return null;
  }
}

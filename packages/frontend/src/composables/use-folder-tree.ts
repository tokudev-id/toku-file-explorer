import { computed, reactive, ref } from "vue";
import type { FolderDto } from "@toku/shared";
import { foldersApi } from "@/api/folders";
import { ApiError } from "@/api/client";

/** A folder plus the UI state the tree keeps for it. */
export interface TreeNode {
  folder: FolderDto;
  depth: number;
  expanded: boolean;
  childrenIds: number[];
}

/** A single row in the flattened, currently-visible view of the tree. */
export interface VisibleRow {
  id: number;
  depth: number;
}

export type FolderTree = ReturnType<typeof useFolderTree>;

function describeError(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return "Something went wrong";
}

/**
 * Owns the left-panel tree.
 *
 * The complete folder structure is fetched once, in a single request, and held
 * in a flat reactive map keyed by id. Expanding and collapsing is then a pure
 * in-memory toggle with no further network traffic.
 *
 * Rendering is kept cheap independently of the tree's size: `visibleRows`
 * flattens only the currently-expanded nodes into a list, and the view
 * virtualises that list so the DOM holds a constant number of rows no matter
 * how many folders exist.
 */
export function useFolderTree() {
  const nodes = reactive(new Map<number, TreeNode>());
  const rootIds = ref<number[]>([]);
  const selectedId = ref<number | null>(null);
  const focusedId = ref<number | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  const isReady = computed(() => rootIds.value.length > 0);

  function getNode(id: number): TreeNode | undefined {
    return nodes.get(id);
  }

  /** Assemble the flat folder list into the tree structure in a single pass. */
  function build(folders: FolderDto[]): void {
    nodes.clear();
    const roots: number[] = [];

    for (const folder of folders) {
      nodes.set(folder.id, { folder, depth: 0, expanded: true, childrenIds: [] });
    }
    for (const folder of folders) {
      if (folder.parentId === null) {
        roots.push(folder.id);
      } else {
        nodes.get(folder.parentId)?.childrenIds.push(folder.id);
      }
    }

    // Assign depth top-down so indentation is correct regardless of input order.
    const stack: Array<{ id: number; depth: number }> = roots.map((id) => ({ id, depth: 0 }));
    while (stack.length > 0) {
      const current = stack.pop()!;
      const node = nodes.get(current.id);
      if (!node) continue;
      node.depth = current.depth;
      for (const childId of node.childrenIds) {
        stack.push({ id: childId, depth: current.depth + 1 });
      }
    }

    rootIds.value = roots;
  }

  async function loadTree(preserveExpansion = false): Promise<void> {
    loading.value = true;
    error.value = null;
    const expandedBefore = new Map<number, boolean>();
    if (preserveExpansion) {
      for (const [id, node] of nodes) expandedBefore.set(id, node.expanded);
    }
    try {
      build(await foldersApi.getTree());
      for (const [id, expanded] of expandedBefore) {
        const node = nodes.get(id);
        if (node) node.expanded = expanded;
      }
    } catch (cause) {
      error.value = describeError(cause);
    } finally {
      loading.value = false;
    }
  }

  /** Re-fetch the tree after a mutation while keeping the open/closed state. */
  function reload(): Promise<void> {
    return loadTree(true);
  }

  /** Pre-order flatten of every node reachable through expanded ancestors. */
  const visibleRows = computed<VisibleRow[]>(() => {
    const rows: VisibleRow[] = [];
    const stack = [...rootIds.value].reverse();
    const depthOf = new Map<number, number>(rootIds.value.map((id) => [id, 0]));

    while (stack.length > 0) {
      const id = stack.pop()!;
      const node = nodes.get(id);
      if (!node) continue;
      const depth = depthOf.get(id) ?? node.depth;
      rows.push({ id, depth });
      if (node.expanded) {
        for (let i = node.childrenIds.length - 1; i >= 0; i -= 1) {
          const childId = node.childrenIds[i]!;
          depthOf.set(childId, depth + 1);
          stack.push(childId);
        }
      }
    }
    return rows;
  });

  function toggle(id: number): void {
    const node = nodes.get(id);
    if (node) node.expanded = !node.expanded;
  }

  function expand(id: number): void {
    const node = nodes.get(id);
    if (node) node.expanded = true;
  }

  function collapse(id: number): void {
    const node = nodes.get(id);
    if (node) node.expanded = false;
  }

  function setExpandedAll(expanded: boolean): void {
    for (const node of nodes.values()) {
      node.expanded = expanded;
    }
  }

  function select(id: number): void {
    selectedId.value = id;
    focusedId.value = id;
  }

  function focus(id: number): void {
    focusedId.value = id;
  }

  /**
   * Move keyboard focus to the row `delta` positions away in the currently
   * visible list, returning the newly focused id (or null at the edge).
   */
  function moveFocus(delta: number): number | null {
    const rows = visibleRows.value;
    if (rows.length === 0) return null;
    const anchor = focusedId.value ?? selectedId.value ?? rows[0]!.id;
    const currentIndex = rows.findIndex((row) => row.id === anchor);
    const nextIndex = Math.min(rows.length - 1, Math.max(0, currentIndex + delta));
    const next = rows[nextIndex]!.id;
    focusedId.value = next;
    return next;
  }

  /** Reveal a folder reached via search by expanding its ancestor chain. */
  function reveal(ancestorIds: number[], folder: FolderDto): void {
    for (const ancestorId of ancestorIds) {
      expand(ancestorId);
    }
    select(folder.id);
  }

  return {
    nodes,
    rootIds,
    selectedId,
    focusedId,
    loading,
    error,
    isReady,
    visibleRows,
    getNode,
    loadTree,
    reload,
    toggle,
    expand,
    collapse,
    expandAll: () => setExpandedAll(true),
    collapseAll: () => setExpandedAll(false),
    select,
    focus,
    moveFocus,
    reveal,
  };
}

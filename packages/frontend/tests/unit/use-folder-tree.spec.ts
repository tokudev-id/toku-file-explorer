import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FolderDto } from "@toku/shared";

vi.mock("@/api/folders", () => ({
  foldersApi: { getTree: vi.fn() },
}));

import { foldersApi } from "@/api/folders";
import { useFolderTree } from "@/composables/use-folder-tree";

const getTree = foldersApi.getTree as ReturnType<typeof vi.fn>;

function folder(
  id: number,
  name: string,
  hasChildren: boolean,
  parentId: number | null,
): FolderDto {
  return { id, name, parentId, hasChildren };
}

// Documents > Work > Reports, plus a sibling root Pictures.
const TREE: FolderDto[] = [
  folder(1, "Documents", true, null),
  folder(4, "Pictures", false, null),
  folder(3, "Reports", false, 2),
  folder(2, "Work", true, 1),
];

beforeEach(() => {
  getTree.mockReset();
  getTree.mockResolvedValue(TREE);
});

describe("useFolderTree", () => {
  it("builds the whole tree from a single request", async () => {
    const tree = useFolderTree();
    await tree.loadTree();
    expect(getTree).toHaveBeenCalledTimes(1);
    expect(tree.rootIds.value).toEqual([1, 4]);
    expect(tree.getNode(1)?.childrenIds).toEqual([2]);
    expect(tree.getNode(2)?.childrenIds).toEqual([3]);
    expect(tree.getNode(3)?.depth).toBe(2);
  });

  it("shows the complete structure by default", async () => {
    const tree = useFolderTree();
    await tree.loadTree();
    expect(tree.visibleRows.value).toEqual([
      { id: 1, depth: 0 },
      { id: 2, depth: 1 },
      { id: 3, depth: 2 },
      { id: 4, depth: 0 },
    ]);
  });

  it("collapses and expands in memory without refetching", async () => {
    const tree = useFolderTree();
    await tree.loadTree();

    tree.collapseAll();
    expect(tree.visibleRows.value.map((r) => r.id)).toEqual([1, 4]);

    tree.toggle(1);
    expect(tree.visibleRows.value.map((r) => r.id)).toEqual([1, 2, 4]);
    expect(getTree).toHaveBeenCalledTimes(1);
  });

  it("moves keyboard focus through the visible rows", async () => {
    const tree = useFolderTree();
    await tree.loadTree();
    // Visible (all expanded): Documents(1), Work(2), Reports(3), Pictures(4).
    expect(tree.moveFocus(1)).toBe(2);
    expect(tree.focusedId.value).toBe(2);
    expect(tree.moveFocus(1)).toBe(3);
    expect(tree.moveFocus(-1)).toBe(2);
  });

  it("clamps focus at the edges of the list", async () => {
    const tree = useFolderTree();
    await tree.loadTree();
    tree.focus(1);
    expect(tree.moveFocus(-1)).toBe(1);
  });

  it("reveals a folder by expanding its ancestor chain and selecting it", async () => {
    const tree = useFolderTree();
    await tree.loadTree();
    tree.collapseAll();

    tree.reveal([1, 2], folder(3, "Reports", false, 2));

    expect(tree.visibleRows.value.map((r) => r.id)).toEqual([1, 2, 3, 4]);
    expect(tree.selectedId.value).toBe(3);
  });
});

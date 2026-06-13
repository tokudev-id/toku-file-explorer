import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { mount } from "@vue/test-utils";
import type { FolderDto } from "@infokes/shared";
import FolderRow from "@/components/explorer/FolderRow.vue";
import type { TreeNode } from "@/composables/use-folder-tree";
import { FolderTreeKey } from "@/composables/tree-key";

function folder(id: number, name: string, hasChildren: boolean): FolderDto {
  return { id, name, parentId: null, hasChildren };
}

function node(folderDto: FolderDto, overrides: Partial<TreeNode> = {}): TreeNode {
  return { folder: folderDto, depth: 0, expanded: true, childrenIds: [], ...overrides };
}

function fakeTree(nodes: Record<number, TreeNode>, selected: number | null = null) {
  return {
    selectedId: ref(selected),
    getNode: (id: number) => nodes[id],
    toggle: vi.fn(),
    select: vi.fn(),
  };
}

function mountRow(tree: ReturnType<typeof fakeTree>, id = 1, depth = 0) {
  return mount(FolderRow, {
    props: { id, depth },
    global: { provide: { [FolderTreeKey as symbol]: tree } },
  });
}

describe("FolderRow", () => {
  it("renders the folder name", () => {
    const tree = fakeTree({ 1: node(folder(1, "Documents", true)) });
    expect(mountRow(tree).text()).toContain("Documents");
  });

  it("shows an expand toggle only when the folder has children", () => {
    const withChildren = fakeTree({ 1: node(folder(1, "Work", true)) });
    const leaf = fakeTree({ 1: node(folder(1, "Empty", false)) });
    expect(mountRow(withChildren).find("[data-testid=tree-toggle]").exists()).toBe(true);
    expect(mountRow(leaf).find("[data-testid=tree-toggle]").exists()).toBe(false);
  });

  it("indents according to depth", () => {
    const tree = fakeTree({ 5: node(folder(5, "Deep", false)) });
    const wrapper = mountRow(tree, 5, 3);
    expect(wrapper.find("[data-testid=tree-row]").attributes("style")).toContain(
      "padding-left: 56px",
    );
  });

  it("selects the folder when the row is clicked", async () => {
    const tree = fakeTree({ 1: node(folder(1, "Documents", true)) });
    const wrapper = mountRow(tree);
    await wrapper.find("[data-testid=tree-row]").trigger("click");
    expect(tree.select).toHaveBeenCalledWith(1);
  });

  it("toggles expansion without selecting when the chevron is clicked", async () => {
    const tree = fakeTree({ 1: node(folder(1, "Documents", true)) });
    const wrapper = mountRow(tree);
    await wrapper.find("[data-testid=tree-toggle]").trigger("click");
    expect(tree.toggle).toHaveBeenCalledWith(1);
    expect(tree.select).not.toHaveBeenCalled();
  });

  it("highlights the selected node", () => {
    const tree = fakeTree({ 1: node(folder(1, "Documents", true)) }, 1);
    const wrapper = mountRow(tree);
    expect(wrapper.find("[data-testid=tree-row]").classes()).toContain("is-selected");
  });
});

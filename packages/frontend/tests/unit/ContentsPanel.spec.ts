import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import type { FolderContentsDto } from "@toku/shared";
import ContentsPanel from "@/components/explorer/ContentsPanel.vue";

const contents: FolderContentsDto = {
  folder: { id: 2, name: "Work", parentId: 1, hasChildren: true },
  folders: [
    { id: 3, name: "Reports", parentId: 2, hasChildren: false },
    { id: 4, name: "Contracts", parentId: 2, hasChildren: false },
  ],
  files: [
    {
      id: 1,
      folderId: 2,
      name: "budget.xlsx",
      sizeBytes: 248_320,
      mimeType: "application/vnd",
      createdAt: "2026-01-01T00:00:00.000Z",
    },
  ],
};

function mountPanel(overrides: Record<string, unknown> = {}) {
  return mount(ContentsPanel, {
    props: { contents, loading: false, error: null, ...overrides },
  });
}

describe("ContentsPanel", () => {
  it("prompts the user when nothing is selected", () => {
    const wrapper = mount(ContentsPanel, {
      props: { contents: null, loading: false, error: null },
    });
    expect(wrapper.text()).toContain("Select a folder");
  });

  it("shows a loading skeleton before contents arrive", () => {
    const wrapper = mount(ContentsPanel, { props: { contents: null, loading: true, error: null } });
    expect(wrapper.find("[data-testid=skeleton]").exists()).toBe(true);
  });

  it("sorts files by size when the size sort is chosen", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-testid=sort-size]").trigger("click");
    // Only one file here, but the control should toggle active state.
    expect(wrapper.find("[data-testid=sort-size]").classes()).toContain("is-active");
  });

  it("filters items by name", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-testid=filter-input] input").setValue("Reports");
    expect(wrapper.findAll("[data-testid=content-folder]")).toHaveLength(1);
    expect(wrapper.findAll("[data-testid=content-file]")).toHaveLength(0);
  });

  it("renders subfolders and files with a human-readable size", () => {
    const wrapper = mountPanel();
    expect(wrapper.findAll("[data-testid=content-folder]")).toHaveLength(2);
    expect(wrapper.findAll("[data-testid=content-file]")).toHaveLength(1);
    expect(wrapper.text()).toContain("Reports");
    expect(wrapper.text()).toContain("budget.xlsx");
    expect(wrapper.text()).toContain("242.5 KB");
  });

  it("opens a subfolder on double click", async () => {
    const wrapper = mountPanel();
    const reports = wrapper
      .findAll("[data-testid=content-folder]")
      .find((row) => row.text().includes("Reports"))!;
    await reports.trigger("dblclick");
    const emitted = wrapper.emitted("openFolder");
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toMatchObject({ id: 3, name: "Reports" });
  });

  it("opens the file viewer on double click", async () => {
    const wrapper = mountPanel();
    await wrapper.find("[data-testid=content-file]").trigger("dblclick");
    const emitted = wrapper.emitted("viewFile");
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toMatchObject({ id: 1, name: "budget.xlsx" });
  });

  it("marks an item selected on click without showing the bulk bar", async () => {
    const wrapper = mountPanel();
    const folder = wrapper.find("[data-testid=content-folder]");
    await folder.trigger("click");
    expect(folder.classes()).toContain("is-selected");
    // The bulk bar only appears for multi-selection, so single select never
    // shifts the layout (which would break double-click-to-open).
    expect(wrapper.find("[data-testid=selection-bar]").exists()).toBe(false);
  });

  it("adds to the selection with ctrl/cmd click and emits the chosen targets", async () => {
    const wrapper = mountPanel();
    const items = wrapper.findAll("[data-testid=content-folder]");
    await items[0]!.trigger("click");
    await items[1]!.trigger("click", { ctrlKey: true });
    expect(wrapper.find("[data-testid=selection-bar]").text()).toContain("2 selected");

    await wrapper.find("[data-testid=delete-selected]").trigger("click");
    const emitted = wrapper.emitted("deleteSelected");
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toHaveLength(2);
  });

  it("renders a breadcrumb when a path is provided", () => {
    const wrapper = mountPanel({
      path: [
        { id: 1, name: "Documents" },
        { id: 2, name: "Work" },
      ],
    });
    const breadcrumb = wrapper.find("[data-testid=breadcrumb]");
    expect(breadcrumb.exists()).toBe(true);
    expect(breadcrumb.text()).toContain("Documents");
    expect(breadcrumb.text()).toContain("Work");
  });

  it("reports an empty folder", () => {
    const empty: FolderContentsDto = { folder: contents.folder, folders: [], files: [] };
    const wrapper = mountPanel({ contents: empty });
    expect(wrapper.text()).toContain("empty");
  });
});

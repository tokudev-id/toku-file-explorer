import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import type { FolderContentsDto } from "@infokes/shared";
import ContentsPanel from "@/components/explorer/ContentsPanel.vue";

const contents: FolderContentsDto = {
  folder: { id: 2, name: "Work", parentId: 1, hasChildren: true },
  folders: [{ id: 3, name: "Reports", parentId: 2, hasChildren: false }],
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

describe("ContentsPanel", () => {
  it("prompts the user when nothing is selected", () => {
    const wrapper = mount(ContentsPanel, {
      props: { contents: null, loading: false, error: null },
    });
    expect(wrapper.text()).toContain("Select a folder");
  });

  it("shows a loading state", () => {
    const wrapper = mount(ContentsPanel, { props: { contents: null, loading: true, error: null } });
    expect(wrapper.text()).toContain("Loading");
  });

  it("renders subfolders and files with a human-readable size", () => {
    const wrapper = mount(ContentsPanel, { props: { contents, loading: false, error: null } });
    expect(wrapper.findAll("[data-testid=content-folder]")).toHaveLength(1);
    expect(wrapper.findAll("[data-testid=content-file]")).toHaveLength(1);
    expect(wrapper.text()).toContain("Reports");
    expect(wrapper.text()).toContain("budget.xlsx");
    expect(wrapper.text()).toContain("242.5 KB");
  });

  it("emits openFolder when a subfolder is clicked", async () => {
    const wrapper = mount(ContentsPanel, { props: { contents, loading: false, error: null } });
    await wrapper.find("[data-testid=content-folder]").trigger("click");
    const emitted = wrapper.emitted("openFolder");
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toMatchObject({ id: 3, name: "Reports" });
  });

  it("reports an empty folder", () => {
    const empty: FolderContentsDto = { folder: contents.folder, folders: [], files: [] };
    const wrapper = mount(ContentsPanel, {
      props: { contents: empty, loading: false, error: null },
    });
    expect(wrapper.text()).toContain("empty");
  });
});

import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { FileDto } from "@toku/shared";
import FileViewer from "@/components/ui/FileViewer.vue";

function mountViewer(file: FileDto) {
  return mount(FileViewer, { props: { show: true, file } });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

function imageFile(): FileDto {
  return {
    id: 5,
    folderId: 1,
    name: "photo.png",
    sizeBytes: 2048,
    mimeType: "image/png",
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("FileViewer", () => {
  it("renders an image preview pointing at the download URL", () => {
    const wrapper = mountViewer(imageFile());
    const img = wrapper.find("img.viewer-image");
    expect(img.exists()).toBe(true);
    expect(img.attributes("src")).toContain("/files/5/download");
  });

  it("shows a fallback note for types without inline preview", () => {
    const wrapper = mountViewer({
      ...imageFile(),
      name: "archive.zip",
      mimeType: "application/zip",
    });
    expect(wrapper.text()).toContain("No inline preview");
  });

  it("emits update:show=false when closed", async () => {
    const wrapper = mountViewer(imageFile());
    await wrapper.find("[data-testid=viewer-close]").trigger("click");
    expect(wrapper.emitted("update:show")![0]).toEqual([false]);
  });

  it("renders a PDF in an iframe (by mime or .pdf extension)", () => {
    const wrapper = mountViewer({ ...imageFile(), name: "doc.pdf", mimeType: "application/pdf" });
    const frame = wrapper.find("[data-testid=viewer-pdf]");
    expect(frame.exists()).toBe(true);
    expect(frame.attributes("src")).toContain("/files/5/download");
  });

  it("pretty-prints JSON content", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, text: async () => '{"a":1,"b":[2,3]}' }),
    );
    const wrapper = mountViewer({
      ...imageFile(),
      name: "data.json",
      mimeType: "application/json",
    });
    await flushPromises();
    const text = wrapper.find("[data-testid=viewer-text]").text();
    expect(text).toContain('"a": 1');
    expect(text).toContain("\n");
  });
});

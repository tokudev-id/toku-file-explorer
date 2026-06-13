import { describe, expect, it } from "vitest";
import { useClipboard } from "@/composables/use-clipboard";

describe("useClipboard", () => {
  it("starts empty", () => {
    const clipboard = useClipboard();
    expect(clipboard.hasEntry.value).toBe(false);
    expect(clipboard.entry.value).toBeNull();
  });

  it("records a copy with mode copy", () => {
    const clipboard = useClipboard();
    clipboard.copy("folder", 3, "Reports");
    expect(clipboard.entry.value).toEqual({ kind: "folder", id: 3, name: "Reports", mode: "copy" });
    expect(clipboard.hasEntry.value).toBe(true);
  });

  it("records a cut with mode cut", () => {
    const clipboard = useClipboard();
    clipboard.cut("file", 7, "a.txt");
    expect(clipboard.entry.value?.mode).toBe("cut");
  });

  it("clears the entry", () => {
    const clipboard = useClipboard();
    clipboard.copy("file", 1, "x");
    clipboard.clear();
    expect(clipboard.hasEntry.value).toBe(false);
  });
});

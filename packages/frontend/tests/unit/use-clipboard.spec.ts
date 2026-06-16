import { describe, expect, it } from "vitest";
import { useClipboard } from "@/composables/use-clipboard";

describe("useClipboard", () => {
  it("starts empty", () => {
    const clipboard = useClipboard();
    expect(clipboard.hasEntry.value).toBe(false);
    expect(clipboard.count.value).toBe(0);
  });

  it("copies a batch in copy mode", () => {
    const clipboard = useClipboard();
    clipboard.copy([
      { kind: "folder", id: 3, name: "Reports" },
      { kind: "file", id: 7, name: "a.txt" },
    ]);
    expect(clipboard.mode.value).toBe("copy");
    expect(clipboard.count.value).toBe(2);
    expect(clipboard.hasEntry.value).toBe(true);
  });

  it("cuts a batch in cut mode", () => {
    const clipboard = useClipboard();
    clipboard.cut([{ kind: "file", id: 7, name: "a.txt" }]);
    expect(clipboard.mode.value).toBe("cut");
    expect(clipboard.items.value).toHaveLength(1);
  });

  it("clears the batch", () => {
    const clipboard = useClipboard();
    clipboard.copy([{ kind: "file", id: 1, name: "x" }]);
    clipboard.clear();
    expect(clipboard.hasEntry.value).toBe(false);
  });
});

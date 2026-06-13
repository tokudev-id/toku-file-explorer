import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/api/folders", () => ({
  foldersApi: { create: vi.fn(), move: vi.fn(), copy: vi.fn(), remove: vi.fn() },
}));
vi.mock("@/api/files", () => ({
  filesApi: { move: vi.fn(), copy: vi.fn() },
}));

import { foldersApi } from "@/api/folders";
import { filesApi } from "@/api/files";
import { useExplorerActions } from "@/composables/use-explorer-actions";
import { useClipboard } from "@/composables/use-clipboard";
import { ref } from "vue";

const create = foldersApi.create as ReturnType<typeof vi.fn>;
const folderMove = foldersApi.move as ReturnType<typeof vi.fn>;
const folderCopy = foldersApi.copy as ReturnType<typeof vi.fn>;
const fileMove = filesApi.move as ReturnType<typeof vi.fn>;

function setup() {
  const reload = vi.fn().mockResolvedValue(undefined);
  const refreshContents = vi.fn().mockResolvedValue(undefined);
  const notify = vi.fn();
  const clipboard = useClipboard();
  const tree = { reload, selectedId: ref<number | null>(null) } as never;
  const actions = useExplorerActions({ tree, refreshContents, clipboard, notify });
  return { actions, reload, refreshContents, notify, clipboard };
}

beforeEach(() => {
  create.mockReset().mockResolvedValue({ id: 9, name: "New", parentId: 1, hasChildren: false });
  folderMove.mockReset().mockResolvedValue({});
  folderCopy.mockReset().mockResolvedValue({});
  fileMove.mockReset().mockResolvedValue({});
});

describe("useExplorerActions", () => {
  it("creates a folder, then refreshes tree and contents", async () => {
    const { actions, reload, refreshContents, notify } = setup();
    await actions.createFolder(1, "New");
    expect(create).toHaveBeenCalledWith(1, "New");
    expect(reload).toHaveBeenCalled();
    expect(refreshContents).toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith("success", expect.stringContaining("New"));
  });

  it("reports an error without throwing when the API fails", async () => {
    const { actions, notify } = setup();
    create.mockRejectedValueOnce(new Error("boom"));
    await actions.createFolder(1, "New");
    expect(notify).toHaveBeenCalledWith("error", expect.any(String));
  });

  it("pastes a copied folder via the copy endpoint", async () => {
    const { actions, clipboard } = setup();
    clipboard.copy("folder", 5, "Docs");
    await actions.paste(2);
    expect(folderCopy).toHaveBeenCalledWith(5, 2);
  });

  it("pastes a cut file via the move endpoint and clears the clipboard", async () => {
    const { actions, clipboard } = setup();
    clipboard.cut("file", 8, "a.txt");
    await actions.paste(2);
    expect(fileMove).toHaveBeenCalledWith(8, 2);
    expect(clipboard.hasEntry.value).toBe(false);
  });
});

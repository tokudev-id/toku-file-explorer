import { describe, expect, it } from "bun:test";
import {
  FolderService,
  MAX_PAGE_SIZE,
  MAX_SEARCH_RESULTS,
} from "../../src/application/folder-service";
import { ConflictError, NotFoundError, ValidationError } from "../../src/domain/errors";
import type { Folder } from "../../src/domain/entities/folder";
import type { FileItem } from "../../src/domain/entities/file";
import type { FolderRepository } from "../../src/domain/ports/folder-repository";
import type { FileRepository, NewFile } from "../../src/domain/ports/file-repository";
import type { FileStorage } from "../../src/domain/ports/file-storage";
import type { Page, Pagination } from "../../src/domain/ports/pagination";

/**
 * In-memory repositories let the service be tested for its actual behaviour
 * (existence checks, pagination clamping, name rules, cycle prevention) without
 * a database. The genuinely SQL-shaped operations (move/copy subtree rewrites)
 * are covered by the integration suite against real Postgres.
 */
class FakeFolderRepository implements FolderRepository {
  lastPagination: Pagination | null = null;
  private nextId = 100;

  constructor(private readonly folders: Folder[]) {}

  async findAll(): Promise<Folder[]> {
    return [...this.folders].sort((a, b) => a.name.localeCompare(b.name));
  }

  async findRoots(page: Pagination): Promise<Page<Folder>> {
    this.lastPagination = page;
    return this.slice(
      this.folders.filter((f) => f.parentId === null),
      page,
    );
  }

  async findChildren(parentId: number, page: Pagination): Promise<Page<Folder>> {
    this.lastPagination = page;
    return this.slice(
      this.folders.filter((f) => f.parentId === parentId),
      page,
    );
  }

  async findById(id: number): Promise<Folder | null> {
    return this.folders.find((f) => f.id === id) ?? null;
  }

  async search(query: string, limit: number): Promise<Folder[]> {
    return this.folders
      .filter((f) => f.name.toLowerCase().includes(query.toLowerCase()))
      .slice(0, limit);
  }

  async findAncestors(folder: Folder): Promise<Folder[]> {
    const ids = folder.path
      .split("/")
      .filter(Boolean)
      .map(Number)
      .filter((id) => id !== folder.id);
    return this.folders.filter((f) => ids.includes(f.id)).sort((a, b) => a.depth - b.depth);
  }

  async childExists(parentId: number | null, name: string): Promise<boolean> {
    return this.folders.some((f) => f.parentId === parentId && f.name === name);
  }

  async create(parentId: number | null, name: string): Promise<Folder> {
    const parent = parentId === null ? null : this.folders.find((f) => f.id === parentId)!;
    const id = this.nextId++;
    const folder: Folder = {
      id,
      parentId,
      name,
      path: parent ? `${parent.path}${id}/` : `/${id}/`,
      depth: parent ? parent.depth + 1 : 0,
      hasChildren: false,
    };
    this.folders.push(folder);
    return folder;
  }

  async rename(id: number, name: string): Promise<Folder> {
    const folder = this.folders.find((f) => f.id === id)!;
    folder.name = name;
    return folder;
  }

  async move(): Promise<Folder> {
    throw new Error("move is exercised by the integration suite");
  }

  async delete(id: number): Promise<void> {
    const index = this.folders.findIndex((f) => f.id === id);
    if (index >= 0) this.folders.splice(index, 1);
  }

  async copySubtree(): Promise<Map<number, number>> {
    throw new Error("copySubtree is exercised by the integration suite");
  }

  private slice(items: Folder[], page: Pagination): Page<Folder> {
    return { items: items.slice(page.offset, page.offset + page.limit), total: items.length };
  }
}

class FakeFileRepository implements FileRepository {
  constructor(private readonly files: FileItem[]) {}

  async findByFolder(folderId: number, page: Pagination): Promise<Page<FileItem>> {
    const matched = this.files.filter((f) => f.folderId === folderId);
    return { items: matched.slice(page.offset, page.offset + page.limit), total: matched.length };
  }

  async findById(id: number): Promise<FileItem | null> {
    return this.files.find((f) => f.id === id) ?? null;
  }

  async fileExists(folderId: number, name: string): Promise<boolean> {
    return this.files.some((f) => f.folderId === folderId && f.name === name);
  }

  async findInSubtree(): Promise<FileItem[]> {
    return [];
  }

  async create(file: NewFile): Promise<FileItem> {
    const created: FileItem = { id: this.files.length + 1, createdAt: new Date(), ...file };
    this.files.push(created);
    return created;
  }

  async rename(id: number, name: string): Promise<FileItem> {
    const file = this.files.find((f) => f.id === id)!;
    file.name = name;
    return file;
  }

  async move(id: number, folderId: number): Promise<FileItem> {
    const file = this.files.find((f) => f.id === id)!;
    file.folderId = folderId;
    return file;
  }

  async delete(id: number): Promise<void> {
    const index = this.files.findIndex((f) => f.id === id);
    if (index >= 0) this.files.splice(index, 1);
  }
}

class FakeStorage implements FileStorage {
  private store = new Map<string, ArrayBuffer>();
  async save(data: ArrayBuffer | Uint8Array): Promise<string> {
    const buffer = data instanceof Uint8Array ? data.slice().buffer : data;
    const key = `key-${this.store.size + 1}`;
    this.store.set(key, buffer);
    return key;
  }
  async read(key: string): Promise<ArrayBuffer | null> {
    return this.store.get(key) ?? null;
  }
  async copy(key: string): Promise<string> {
    return this.save(this.store.get(key)!);
  }
  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }
}

function folder(
  id: number,
  parentId: number | null,
  name: string,
  path: string,
  depth: number,
): Folder {
  return { id, parentId, name, path, depth, hasChildren: false };
}

function baseFolders(): Folder[] {
  return [
    folder(1, null, "Documents", "/1/", 0),
    folder(2, 1, "Work", "/1/2/", 1),
    folder(3, 2, "Reports", "/1/2/3/", 2),
    folder(4, null, "Pictures", "/4/", 0),
  ];
}

const FILES: FileItem[] = [
  {
    id: 1,
    folderId: 3,
    name: "q1.pdf",
    sizeBytes: 100,
    mimeType: "application/pdf",
    createdAt: new Date(),
    storageKey: null,
  },
];

function makeService(): { service: FolderService; folders: FakeFolderRepository } {
  const folders = new FakeFolderRepository(baseFolders());
  const service = new FolderService(folders, new FakeFileRepository([...FILES]), new FakeStorage());
  return { service, folders };
}

describe("FolderService.listFolders", () => {
  it("returns root folders when parentId is null", async () => {
    const { service } = makeService();
    const result = await service.listFolders(null, { limit: 100, offset: 0 });
    expect(result.items.map((f) => f.name).sort()).toEqual(["Documents", "Pictures"]);
    expect(result.total).toBe(2);
  });

  it("returns direct children of a folder", async () => {
    const { service } = makeService();
    const result = await service.listFolders(1, { limit: 100, offset: 0 });
    expect(result.items.map((f) => f.name)).toEqual(["Work"]);
  });

  it("throws NotFound when the parent does not exist", async () => {
    const { service } = makeService();
    await expect(service.listFolders(999, { limit: 100, offset: 0 })).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it("clamps an oversized limit to the maximum page size", async () => {
    const { service, folders } = makeService();
    await service.listFolders(null, { limit: 10_000, offset: -5 });
    expect(folders.lastPagination).toEqual({ limit: MAX_PAGE_SIZE, offset: 0 });
  });
});

describe("FolderService.getTree", () => {
  it("returns every folder in the hierarchy", async () => {
    const { service } = makeService();
    const tree = await service.getTree();
    expect(tree).toHaveLength(4);
    expect(tree.map((f) => f.name)).toContain("Reports");
  });
});

describe("FolderService.search", () => {
  it("rejects an empty query", async () => {
    const { service } = makeService();
    await expect(service.search("   ")).rejects.toBeInstanceOf(ValidationError);
  });

  it("attaches the ancestor chain to each hit", async () => {
    const { service } = makeService();
    const results = await service.search("Reports");
    expect(results).toHaveLength(1);
    expect(results[0]!.folder.name).toBe("Reports");
    expect(results[0]!.ancestors.map((a) => a.name)).toEqual(["Documents", "Work"]);
  });

  it("never returns more than the maximum number of results", async () => {
    const { service } = makeService();
    const results = await service.search("o", 10_000);
    expect(results.length).toBeLessThanOrEqual(MAX_SEARCH_RESULTS);
  });
});

describe("FolderService.createFolder", () => {
  it("creates a folder under a parent", async () => {
    const { service } = makeService();
    const created = await service.createFolder(1, "New");
    expect(created.name).toBe("New");
    expect(created.parentId).toBe(1);
  });

  it("rejects a blank name", async () => {
    const { service } = makeService();
    await expect(service.createFolder(1, "   ")).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a name containing a slash", async () => {
    const { service } = makeService();
    await expect(service.createFolder(1, "a/b")).rejects.toBeInstanceOf(ValidationError);
  });

  it("rejects a duplicate name in the same parent", async () => {
    const { service } = makeService();
    await expect(service.createFolder(1, "Work")).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("FolderService.renameFolder", () => {
  it("rejects renaming to a name a sibling already uses", async () => {
    const { service } = makeService();
    await service.createFolder(1, "Personal");
    await expect(service.renameFolder(2, "Personal")).rejects.toBeInstanceOf(ConflictError);
  });
});

describe("FolderService.moveFolder", () => {
  it("refuses to move a folder into its own descendant", async () => {
    const { service } = makeService();
    // Documents (1) cannot move under Reports (3), which is inside it.
    await expect(service.moveFolder(1, 3)).rejects.toBeInstanceOf(ValidationError);
  });

  it("is a no-op when the parent is unchanged", async () => {
    const { service } = makeService();
    const result = await service.moveFolder(2, 1);
    expect(result.id).toBe(2);
  });
});

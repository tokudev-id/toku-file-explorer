import type { Folder } from "../domain/entities/folder";
import type { FileItem } from "../domain/entities/file";
import { ConflictError, NotFoundError, ValidationError } from "../domain/errors";
import type { FolderRepository } from "../domain/ports/folder-repository";
import type { FileRepository } from "../domain/ports/file-repository";
import type { FileStorage } from "../domain/ports/file-storage";
import type { Page, Pagination } from "../domain/ports/pagination";
import { normalizeName, uniqueName } from "./name-rules";

export const MAX_PAGE_SIZE = 200;
export const MAX_SEARCH_RESULTS = 50;

/** A folder paired with the ancestor chain that leads to it. */
export interface FolderWithAncestors {
  folder: Folder;
  ancestors: Folder[];
}

/** The direct contents of a folder: its subfolders and its files. */
export interface FolderContents {
  folder: Folder;
  folders: Folder[];
  files: FileItem[];
}

/**
 * Folder use cases. Depends only on the repository ports, which keeps the
 * business rules (pagination limits, existence checks, search constraints)
 * independent of Postgres and trivial to unit test against fakes.
 */
export class FolderService {
  constructor(
    private readonly folders: FolderRepository,
    private readonly files: FileRepository,
    private readonly storage: FileStorage,
  ) {}

  /**
   * The complete folder hierarchy, returned flat. The client assembles and
   * renders the tree; see the repository note on why this stays a single query.
   */
  async getTree(): Promise<Folder[]> {
    return this.folders.findAll();
  }

  /** List root folders or the direct children of `parentId`. */
  async listFolders(parentId: number | null, page: Pagination): Promise<Page<Folder>> {
    const normalized = this.normalizePage(page);
    if (parentId === null) {
      return this.folders.findRoots(normalized);
    }
    await this.requireFolder(parentId);
    return this.folders.findChildren(parentId, normalized);
  }

  async getFolder(id: number): Promise<Folder> {
    return this.requireFolder(id);
  }

  /**
   * The right-panel payload: subfolders and files of one folder, fetched in a
   * single use case so the UI needs one round trip to populate the panel.
   */
  async getContents(
    id: number,
    foldersPage: Pagination,
    filesPage: Pagination,
  ): Promise<FolderContents> {
    const folder = await this.requireFolder(id);
    const subfolders = await this.folders.findChildren(id, this.normalizePage(foldersPage));
    const files = await this.files.findByFolder(id, this.normalizePage(filesPage));
    return { folder, folders: subfolders.items, files: files.items };
  }

  /** List the files directly inside a folder. */
  async listFiles(folderId: number, page: Pagination): Promise<Page<FileItem>> {
    await this.requireFolder(folderId);
    return this.files.findByFolder(folderId, this.normalizePage(page));
  }

  /**
   * Search folders by name. Each hit carries its ancestor chain so the tree can
   * expand straight to the match.
   */
  async search(rawQuery: string, limit = MAX_SEARCH_RESULTS): Promise<FolderWithAncestors[]> {
    const query = rawQuery.trim();
    if (query.length === 0) {
      throw new ValidationError("Search query must not be empty");
    }
    const cappedLimit = this.clamp(limit, 1, MAX_SEARCH_RESULTS);
    const matches = await this.folders.search(query, cappedLimit);
    return Promise.all(
      matches.map(async (folder) => ({
        folder,
        ancestors: await this.folders.findAncestors(folder),
      })),
    );
  }

  async createFolder(parentId: number | null, rawName: string): Promise<Folder> {
    const name = normalizeName(rawName);
    if (parentId !== null) await this.requireFolder(parentId);
    if (await this.folders.childExists(parentId, name)) {
      throw new ConflictError(`A folder named "${name}" already exists here`);
    }
    return this.folders.create(parentId, name);
  }

  async renameFolder(id: number, rawName: string): Promise<Folder> {
    const name = normalizeName(rawName);
    const folder = await this.requireFolder(id);
    if (name === folder.name) return folder;
    if (await this.folders.childExists(folder.parentId, name)) {
      throw new ConflictError(`A folder named "${name}" already exists here`);
    }
    return this.folders.rename(id, name);
  }

  async moveFolder(id: number, newParentId: number | null): Promise<Folder> {
    const folder = await this.requireFolder(id);
    if (newParentId === folder.parentId) return folder;

    let parent: Folder | null = null;
    if (newParentId !== null) {
      parent = await this.requireFolder(newParentId);
      this.assertNotIntoSubtree(folder, parent);
    }
    if (await this.folders.childExists(newParentId, folder.name)) {
      throw new ConflictError(`A folder named "${folder.name}" already exists in the destination`);
    }
    return this.folders.move(id, newParentId);
  }

  async deleteFolder(id: number): Promise<void> {
    const folder = await this.requireFolder(id);
    // Remove the bytes of every file in the subtree before the cascading
    // database delete drops the rows that point at them.
    const files = await this.files.findInSubtree(folder.path);
    await Promise.all(
      files.filter((file) => file.storageKey).map((file) => this.storage.delete(file.storageKey!)),
    );
    await this.folders.delete(id);
  }

  async copyFolder(id: number, targetParentId: number | null): Promise<Folder> {
    const folder = await this.requireFolder(id);
    let target: Folder | null = null;
    if (targetParentId !== null) {
      target = await this.requireFolder(targetParentId);
      this.assertNotIntoSubtree(folder, target);
    }

    const name = await uniqueName(folder.name, (candidate) =>
      this.folders.childExists(targetParentId, candidate),
    );
    const idMapping = await this.folders.copySubtree(id, targetParentId, name);

    // Re-home a copy of every file under the original subtree into its new
    // folder, duplicating the stored bytes so the copy is independent.
    const files = await this.files.findInSubtree(folder.path);
    for (const file of files) {
      const newFolderId = idMapping.get(file.folderId);
      if (newFolderId === undefined) continue;
      const storageKey = file.storageKey ? await this.storage.copy(file.storageKey) : null;
      await this.files.create({
        folderId: newFolderId,
        name: file.name,
        sizeBytes: file.sizeBytes,
        mimeType: file.mimeType,
        storageKey,
      });
    }

    const copied = await this.folders.findById(idMapping.get(id)!);
    if (!copied) throw new Error("Copied folder could not be loaded");
    return copied;
  }

  /** Reject moving or copying a folder into itself or one of its descendants. */
  private assertNotIntoSubtree(folder: Folder, destination: Folder): void {
    if (destination.path.startsWith(folder.path)) {
      throw new ValidationError("A folder cannot be moved or copied into itself");
    }
  }

  private async requireFolder(id: number): Promise<Folder> {
    const folder = await this.folders.findById(id);
    if (!folder) {
      throw new NotFoundError("Folder", id);
    }
    return folder;
  }

  private normalizePage(page: Pagination): Pagination {
    return {
      limit: this.clamp(page.limit, 1, MAX_PAGE_SIZE),
      offset: Math.max(0, Math.floor(page.offset)),
    };
  }

  private clamp(value: number, min: number, max: number): number {
    if (Number.isNaN(value)) return min;
    return Math.min(max, Math.max(min, Math.floor(value)));
  }
}

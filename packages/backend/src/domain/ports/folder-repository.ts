import type { Folder } from "../entities/folder";
import type { Page, Pagination } from "./pagination";

/**
 * Persistence boundary for folders. The application layer depends on this
 * interface, not on Postgres, so the storage engine can be swapped or mocked
 * without touching business logic.
 */
export interface FolderRepository {
  /**
   * Every folder in the hierarchy, ordered by name. Returned flat so the caller
   * can assemble the tree in a single linear pass; `hasChildren` is computed
   * set-based in one query rather than per row.
   */
  findAll(): Promise<Folder[]>;

  /** Top-level folders (those with no parent). */
  findRoots(page: Pagination): Promise<Page<Folder>>;

  /** Direct subfolders of a given folder. */
  findChildren(parentId: number, page: Pagination): Promise<Page<Folder>>;

  findById(id: number): Promise<Folder | null>;

  /** Case-insensitive substring match on folder name. */
  search(query: string, limit: number): Promise<Folder[]>;

  /**
   * Ancestors of a folder ordered from the root down to its direct parent.
   * Derived from the folder's materialised path in a single query.
   */
  findAncestors(folder: Folder): Promise<Folder[]>;

  /** Whether a folder with `name` already exists directly under `parentId`. */
  childExists(parentId: number | null, name: string): Promise<boolean>;

  create(parentId: number | null, name: string): Promise<Folder>;

  rename(id: number, name: string): Promise<Folder>;

  /** Reparent a folder, rewriting the materialised path of its whole subtree. */
  move(id: number, newParentId: number | null): Promise<Folder>;

  delete(id: number): Promise<void>;

  /**
   * Duplicate a folder and its entire subtree under a new parent with a new
   * root name. Returns a map of original folder id to its copy's id so the
   * caller can re-home the copied files.
   */
  copySubtree(
    id: number,
    newParentId: number | null,
    newName: string,
  ): Promise<Map<number, number>>;
}

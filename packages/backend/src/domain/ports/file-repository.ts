import type { FileItem } from "../entities/file";
import type { Page, Pagination } from "./pagination";

export interface NewFile {
  folderId: number;
  name: string;
  sizeBytes: number;
  mimeType: string;
  storageKey: string | null;
}

/** Persistence boundary for files. */
export interface FileRepository {
  findByFolder(folderId: number, page: Pagination): Promise<Page<FileItem>>;

  findById(id: number): Promise<FileItem | null>;

  /** Whether a file with `name` already exists in `folderId`. */
  fileExists(folderId: number, name: string): Promise<boolean>;

  /** Every file inside the subtree rooted at the folder with `pathPrefix`. */
  findInSubtree(pathPrefix: string): Promise<FileItem[]>;

  create(file: NewFile): Promise<FileItem>;

  rename(id: number, name: string): Promise<FileItem>;

  move(id: number, folderId: number): Promise<FileItem>;

  delete(id: number): Promise<void>;
}

/**
 * Transport contracts shared by the backend and the frontend.
 *
 * Keeping the wire shape in one place means a change to an API response is a
 * compile error on both sides instead of a runtime surprise.
 */

/** A folder as it travels over the wire. */
export interface FolderDto {
  id: number;
  name: string;
  parentId: number | null;
  /**
   * Whether the folder has at least one child folder. The tree uses this to
   * decide if an expand affordance should be shown without having to fetch the
   * children first.
   */
  hasChildren: boolean;
}

/** A file as it travels over the wire. */
export interface FileDto {
  id: number;
  folderId: number;
  name: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: string;
}

/** The contents of a single folder: its direct subfolders and its files. */
export interface FolderContentsDto {
  folder: FolderDto;
  folders: FolderDto[];
  files: FileDto[];
}

/** A search hit, carrying the ancestor chain so the tree can reveal the match. */
export interface FolderSearchResultDto {
  folder: FolderDto;
  /** Ancestor folder ids ordered from root to the direct parent. */
  ancestorIds: number[];
  /** Human readable location, e.g. "Documents / Projects / Infokes". */
  path: string;
}

/** Cursor-free pagination metadata returned alongside list endpoints. */
export interface PaginationMeta {
  total: number;
  limit: number;
  offset: number;
}

/** Standard envelope for collection responses. */
export interface CollectionResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

/** Standard envelope for single-resource responses. */
export interface ItemResponse<T> {
  data: T;
}

/** Standard error body. */
export interface ErrorResponse {
  error: {
    code: string;
    message: string;
  };
}

/** A file that lives inside a folder. */
export interface FileItem {
  id: number;
  folderId: number;
  name: string;
  sizeBytes: number;
  mimeType: string;
  createdAt: Date;
  /** On-disk storage key, or null for metadata-only rows (e.g. seed data). */
  storageKey: string | null;
}

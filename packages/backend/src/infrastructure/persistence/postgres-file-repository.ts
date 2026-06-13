import type { SQL } from "bun";
import type { FileItem } from "../../domain/entities/file";
import type { FileRepository, NewFile } from "../../domain/ports/file-repository";
import type { Page, Pagination } from "../../domain/ports/pagination";

interface FileRow {
  id: number;
  folder_id: number;
  name: string;
  size_bytes: string | number;
  mime_type: string;
  created_at: string | Date;
  storage_key: string | null;
}

/** Postgres-backed implementation of the file persistence port. */
export class PostgresFileRepository implements FileRepository {
  constructor(private readonly sql: SQL) {}

  async findByFolder(folderId: number, page: Pagination): Promise<Page<FileItem>> {
    const rows = (await this.sql`
      SELECT id, folder_id, name, size_bytes, mime_type, created_at, storage_key
      FROM files
      WHERE folder_id = ${folderId}
      ORDER BY name
      LIMIT ${page.limit} OFFSET ${page.offset}
    `) as FileRow[];

    const totals = (await this.sql`
      SELECT count(*)::int AS total FROM files WHERE folder_id = ${folderId}
    `) as Array<{ total: number }>;

    return { items: rows.map(toFile), total: totals[0]?.total ?? 0 };
  }

  async findById(id: number): Promise<FileItem | null> {
    const rows = (await this.sql`
      SELECT id, folder_id, name, size_bytes, mime_type, created_at, storage_key
      FROM files WHERE id = ${id}
    `) as FileRow[];
    const row = rows[0];
    return row ? toFile(row) : null;
  }

  async fileExists(folderId: number, name: string): Promise<boolean> {
    const rows = (await this.sql`
      SELECT EXISTS (SELECT 1 FROM files WHERE folder_id = ${folderId} AND name = ${name}) AS present
    `) as Array<{ present: boolean }>;
    return rows[0]?.present ?? false;
  }

  async findInSubtree(pathPrefix: string): Promise<FileItem[]> {
    const rows = (await this.sql`
      SELECT f.id, f.folder_id, f.name, f.size_bytes, f.mime_type, f.created_at, f.storage_key
      FROM files f
      JOIN folders fo ON fo.id = f.folder_id
      WHERE fo.path LIKE ${pathPrefix + "%"}
    `) as FileRow[];
    return rows.map(toFile);
  }

  async create(file: NewFile): Promise<FileItem> {
    const rows = (await this.sql`
      INSERT INTO files (folder_id, name, size_bytes, mime_type, storage_key)
      VALUES (${file.folderId}, ${file.name}, ${file.sizeBytes}, ${file.mimeType}, ${file.storageKey})
      RETURNING id, folder_id, name, size_bytes, mime_type, created_at, storage_key
    `) as FileRow[];
    return toFile(rows[0]!);
  }

  async rename(id: number, name: string): Promise<FileItem> {
    const rows = (await this.sql`
      UPDATE files SET name = ${name} WHERE id = ${id}
      RETURNING id, folder_id, name, size_bytes, mime_type, created_at, storage_key
    `) as FileRow[];
    if (!rows[0]) throw new Error(`File ${id} not found`);
    return toFile(rows[0]);
  }

  async move(id: number, folderId: number): Promise<FileItem> {
    const rows = (await this.sql`
      UPDATE files SET folder_id = ${folderId} WHERE id = ${id}
      RETURNING id, folder_id, name, size_bytes, mime_type, created_at, storage_key
    `) as FileRow[];
    if (!rows[0]) throw new Error(`File ${id} not found`);
    return toFile(rows[0]);
  }

  async delete(id: number): Promise<void> {
    await this.sql`DELETE FROM files WHERE id = ${id}`;
  }
}

function toFile(row: FileRow): FileItem {
  return {
    id: row.id,
    folderId: row.folder_id,
    name: row.name,
    sizeBytes: Number(row.size_bytes),
    mimeType: row.mime_type,
    createdAt: new Date(row.created_at),
    storageKey: row.storage_key,
  };
}

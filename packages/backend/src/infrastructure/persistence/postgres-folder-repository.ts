import type { SQL } from "bun";
import type { Folder } from "../../domain/entities/folder";
import type { FolderRepository } from "../../domain/ports/folder-repository";
import type { Page, Pagination } from "../../domain/ports/pagination";

interface FolderRow {
  id: number;
  parent_id: number | null;
  name: string;
  path: string;
  depth: number;
  has_children: boolean;
}

/** Postgres-backed implementation of the folder persistence port. */
export class PostgresFolderRepository implements FolderRepository {
  constructor(private readonly sql: SQL) {}

  async findAll(): Promise<Folder[]> {
    // hasChildren is derived from the distinct set of parent ids in a single
    // hash semi-join, so the cost is one pass over the table rather than a
    // correlated subquery per row.
    const rows = (await this.sql`
      SELECT f.id, f.parent_id, f.name, f.path, f.depth,
             (p.parent_id IS NOT NULL) AS has_children
      FROM folders f
      LEFT JOIN (SELECT DISTINCT parent_id FROM folders WHERE parent_id IS NOT NULL) p
        ON p.parent_id = f.id
      ORDER BY f.name
    `) as FolderRow[];

    return rows.map(toFolder);
  }

  async findRoots(page: Pagination): Promise<Page<Folder>> {
    const rows = (await this.sql`
      SELECT f.id, f.parent_id, f.name, f.path, f.depth,
             EXISTS (SELECT 1 FROM folders c WHERE c.parent_id = f.id) AS has_children
      FROM folders f
      WHERE f.parent_id IS NULL
      ORDER BY f.name
      LIMIT ${page.limit} OFFSET ${page.offset}
    `) as FolderRow[];

    const totals = (await this.sql`
      SELECT count(*)::int AS total FROM folders WHERE parent_id IS NULL
    `) as Array<{ total: number }>;

    return { items: rows.map(toFolder), total: totals[0]?.total ?? 0 };
  }

  async findChildren(parentId: number, page: Pagination): Promise<Page<Folder>> {
    const rows = (await this.sql`
      SELECT f.id, f.parent_id, f.name, f.path, f.depth,
             EXISTS (SELECT 1 FROM folders c WHERE c.parent_id = f.id) AS has_children
      FROM folders f
      WHERE f.parent_id = ${parentId}
      ORDER BY f.name
      LIMIT ${page.limit} OFFSET ${page.offset}
    `) as FolderRow[];

    const totals = (await this.sql`
      SELECT count(*)::int AS total FROM folders WHERE parent_id = ${parentId}
    `) as Array<{ total: number }>;

    return { items: rows.map(toFolder), total: totals[0]?.total ?? 0 };
  }

  async findById(id: number): Promise<Folder | null> {
    const rows = (await this.sql`
      SELECT f.id, f.parent_id, f.name, f.path, f.depth,
             EXISTS (SELECT 1 FROM folders c WHERE c.parent_id = f.id) AS has_children
      FROM folders f
      WHERE f.id = ${id}
    `) as FolderRow[];

    const row = rows[0];
    return row ? toFolder(row) : null;
  }

  async search(query: string, limit: number): Promise<Folder[]> {
    const pattern = `%${escapeLike(query)}%`;
    const rows = (await this.sql`
      SELECT f.id, f.parent_id, f.name, f.path, f.depth,
             EXISTS (SELECT 1 FROM folders c WHERE c.parent_id = f.id) AS has_children
      FROM folders f
      WHERE f.name ILIKE ${pattern}
      ORDER BY similarity(f.name, ${query}) DESC, f.name
      LIMIT ${limit}
    `) as FolderRow[];

    return rows.map(toFolder);
  }

  async findAncestors(folder: Folder): Promise<Folder[]> {
    const ancestorIds = parseAncestorIds(folder.path, folder.id);
    if (ancestorIds.length === 0) return [];

    const rows = (await this.sql`
      SELECT f.id, f.parent_id, f.name, f.path, f.depth,
             EXISTS (SELECT 1 FROM folders c WHERE c.parent_id = f.id) AS has_children
      FROM folders f
      WHERE f.id IN ${this.sql(ancestorIds)}
      ORDER BY f.depth
    `) as FolderRow[];

    return rows.map(toFolder);
  }

  async childExists(parentId: number | null, name: string): Promise<boolean> {
    const rows = (await this.sql`
      SELECT EXISTS (
        SELECT 1 FROM folders
        WHERE name = ${name} AND parent_id IS NOT DISTINCT FROM ${parentId}
      ) AS present
    `) as Array<{ present: boolean }>;
    return rows[0]?.present ?? false;
  }

  async create(parentId: number | null, name: string): Promise<Folder> {
    const rows = (await this.sql`
      INSERT INTO folders (parent_id, name) VALUES (${parentId}, ${name})
      RETURNING id, parent_id, name, path, depth
    `) as Array<Omit<FolderRow, "has_children">>;
    return toFolder({ ...rows[0]!, has_children: false });
  }

  async rename(id: number, name: string): Promise<Folder> {
    await this.sql`UPDATE folders SET name = ${name}, updated_at = now() WHERE id = ${id}`;
    const updated = await this.findById(id);
    if (!updated) throw new Error(`Folder ${id} disappeared during rename`);
    return updated;
  }

  async move(id: number, newParentId: number | null): Promise<Folder> {
    await this.sql.begin(async (tx) => {
      const nodes = (await tx`
        SELECT path, depth FROM folders WHERE id = ${id}
      `) as Array<{ path: string; depth: number }>;
      const node = nodes[0];
      if (!node) throw new Error(`Folder ${id} not found`);

      let newDepth = 0;
      let newPath = `/${id}/`;
      if (newParentId !== null) {
        const parents = (await tx`
          SELECT path, depth FROM folders WHERE id = ${newParentId}
        `) as Array<{ path: string; depth: number }>;
        const parent = parents[0];
        if (!parent) throw new Error(`Parent folder ${newParentId} not found`);
        newPath = `${parent.path}${id}/`;
        newDepth = parent.depth + 1;
      }

      const depthDelta = newDepth - node.depth;
      // Rewrite the node and every descendant in one statement: swap the old
      // path prefix for the new one and shift depth by the same delta.
      await tx`
        UPDATE folders
        SET parent_id = CASE WHEN id = ${id} THEN ${newParentId} ELSE parent_id END,
            path = ${newPath} || substring(path FROM ${node.path.length + 1}),
            depth = depth + ${depthDelta}
        WHERE path LIKE ${node.path + "%"}
      `;
    });

    const moved = await this.findById(id);
    if (!moved) throw new Error(`Folder ${id} disappeared during move`);
    return moved;
  }

  async delete(id: number): Promise<void> {
    await this.sql`DELETE FROM folders WHERE id = ${id}`;
  }

  async copySubtree(
    id: number,
    newParentId: number | null,
    newName: string,
  ): Promise<Map<number, number>> {
    const mapping = new Map<number, number>();

    await this.sql.begin(async (tx) => {
      const roots = (await tx`SELECT path FROM folders WHERE id = ${id}`) as Array<{
        path: string;
      }>;
      const root = roots[0];
      if (!root) throw new Error(`Folder ${id} not found`);

      const subtree = (await tx`
        SELECT id, parent_id, name FROM folders
        WHERE path LIKE ${root.path + "%"}
        ORDER BY depth
      `) as Array<{ id: number; parent_id: number | null; name: string }>;

      for (const folder of subtree) {
        const isRoot = folder.id === id;
        const targetParent = isRoot ? newParentId : mapping.get(folder.parent_id!)!;
        const targetName = isRoot ? newName : folder.name;
        const inserted = (await tx`
          INSERT INTO folders (parent_id, name) VALUES (${targetParent}, ${targetName})
          RETURNING id
        `) as Array<{ id: number }>;
        mapping.set(folder.id, inserted[0]!.id);
      }
    });

    return mapping;
  }
}

function toFolder(row: FolderRow): Folder {
  return {
    id: row.id,
    parentId: row.parent_id,
    name: row.name,
    path: row.path,
    depth: row.depth,
    hasChildren: row.has_children,
  };
}

/** Escape LIKE/ILIKE wildcards so user input is matched literally. */
function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (char) => `\\${char}`);
}

/**
 * Extract ancestor ids from a materialised path such as '/3/9/27/', dropping
 * the folder's own id so only true ancestors remain (ordered root first).
 */
export function parseAncestorIds(path: string, selfId: number): number[] {
  return path
    .split("/")
    .filter((segment) => segment.length > 0)
    .map((segment) => Number(segment))
    .filter((id) => Number.isFinite(id) && id !== selfId);
}

import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { SQL } from "bun";
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { createContainer, type Container } from "../../src/container";
import { buildApp } from "../../src/interfaces/http/app";

const STORAGE_DIR = join(import.meta.dir, "../../.storage-test");

const TEST_URL = process.env.TEST_DATABASE_URL;

/**
 * Drives the assembled HTTP application against a real Postgres test database,
 * verifying the wiring from route to SQL and back. Skips automatically when no
 * TEST_DATABASE_URL is configured so the suite stays runnable anywhere.
 */
describe.skipIf(!TEST_URL)("Folders API (integration)", () => {
  let container: Container;
  let app: ReturnType<typeof buildApp>;
  let admin: SQL;

  beforeAll(async () => {
    admin = new SQL(TEST_URL!);
    await admin.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    const dir = join(import.meta.dir, "../../db/migrations");
    const migrations = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
    for (const file of migrations) {
      await admin.unsafe(await Bun.file(join(dir, file)).text());
    }

    // Deterministic fixture. Insert order fixes the identity ids to 1..4.
    await admin`INSERT INTO folders (name, parent_id) VALUES ('Documents', NULL)`;
    await admin`INSERT INTO folders (name, parent_id) VALUES ('Work', 1)`;
    await admin`INSERT INTO folders (name, parent_id) VALUES ('Reports', 2)`;
    await admin`INSERT INTO folders (name, parent_id) VALUES ('Pictures', NULL)`;
    await admin`INSERT INTO files (folder_id, name, size_bytes, mime_type) VALUES (3, 'q1.pdf', 1024, 'application/pdf')`;

    container = createContainer(TEST_URL!, STORAGE_DIR);
    app = buildApp(container.folderService, container.fileService, { corsOrigin: "*" });
  });

  afterAll(async () => {
    await container.database.close();
    await admin.close();
    await rm(STORAGE_DIR, { recursive: true, force: true });
  });

  async function get(path: string): Promise<{ status: number; body: any }> {
    const res = await app.handle(new Request(`http://localhost${path}`));
    return { status: res.status, body: await res.json() };
  }

  async function send(method: string, path: string, payload?: unknown) {
    const res = await app.handle(
      new Request(`http://localhost${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: payload === undefined ? undefined : JSON.stringify(payload),
      }),
    );
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : null };
  }

  it("reports liveness", async () => {
    const { status, body } = await get("/health");
    expect(status).toBe(200);
    expect(body.status).toBe("ok");
  });

  it("lists root folders", async () => {
    const { status, body } = await get("/api/v1/folders");
    expect(status).toBe(200);
    expect(body.data.map((f: any) => f.name).sort()).toEqual(["Documents", "Pictures"]);
    expect(body.meta.total).toBe(2);
  });

  it("flags folders that have children", async () => {
    const { body } = await get("/api/v1/folders");
    const documents = body.data.find((f: any) => f.name === "Documents");
    const pictures = body.data.find((f: any) => f.name === "Pictures");
    expect(documents.hasChildren).toBe(true);
    expect(pictures.hasChildren).toBe(false);
  });

  it("returns the complete tree, flat, with hasChildren flags", async () => {
    const { status, body } = await get("/api/v1/folders/tree");
    expect(status).toBe(200);
    expect(body.data.map((f: any) => f.name).sort()).toEqual([
      "Documents",
      "Pictures",
      "Reports",
      "Work",
    ]);
    expect(body.meta.total).toBe(4);
    const work = body.data.find((f: any) => f.name === "Work");
    const reports = body.data.find((f: any) => f.name === "Reports");
    expect(work.hasChildren).toBe(true);
    expect(reports.hasChildren).toBe(false);
  });

  it("lists direct children via parentId", async () => {
    const { body } = await get("/api/v1/folders?parentId=1");
    expect(body.data.map((f: any) => f.name)).toEqual(["Work"]);
  });

  it("returns folder contents with subfolders and files", async () => {
    const { body } = await get("/api/v1/folders/2/contents");
    expect(body.data.folder.name).toBe("Work");
    expect(body.data.folders.map((f: any) => f.name)).toEqual(["Reports"]);
  });

  it("lists files in a folder", async () => {
    const { body } = await get("/api/v1/folders/3/files");
    expect(body.data).toHaveLength(1);
    expect(body.data[0].name).toBe("q1.pdf");
    expect(body.data[0].sizeBytes).toBe(1024);
  });

  it("searches folders and returns the ancestor path", async () => {
    const { body } = await get("/api/v1/folders/search?q=rep");
    expect(body.data).toHaveLength(1);
    expect(body.data[0].folder.name).toBe("Reports");
    expect(body.data[0].ancestorIds).toEqual([1, 2]);
    expect(body.data[0].path).toBe("Documents / Work / Reports");
  });

  it("returns 404 for an unknown folder", async () => {
    const { status, body } = await get("/api/v1/folders/99999");
    expect(status).toBe(404);
    expect(body.error.code).toBe("NOT_FOUND");
  });

  it("rejects an empty search query", async () => {
    const { status } = await get("/api/v1/folders/search?q=");
    expect(status).toBe(422);
  });

  it("creates, renames, moves, then deletes a folder", async () => {
    const created = await send("POST", "/api/v1/folders", { parentId: 4, name: "Albums" });
    expect(created.status).toBe(201);
    const id = created.body.data.id;

    const renamed = await send("PATCH", `/api/v1/folders/${id}`, { name: "Albums 2025" });
    expect(renamed.body.data.name).toBe("Albums 2025");

    const moved = await send("PATCH", `/api/v1/folders/${id}`, { parentId: null });
    expect(moved.body.data.parentId).toBeNull();

    const removed = await send("DELETE", `/api/v1/folders/${id}`);
    expect(removed.status).toBe(204);
    expect((await get(`/api/v1/folders/${id}`)).status).toBe(404);
  });

  it("rejects a duplicate folder name with 409", async () => {
    const res = await send("POST", "/api/v1/folders", { parentId: 1, name: "Work" });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("CONFLICT");
  });

  it("refuses to move a folder into its own subtree", async () => {
    const res = await send("PATCH", "/api/v1/folders/1", { parentId: 2 });
    expect(res.status).toBe(400);
  });

  it("copies a folder and its subtree", async () => {
    const copy = await send("POST", "/api/v1/folders/1/copy", { targetParentId: 4 });
    expect(copy.status).toBe(201);
    const newId = copy.body.data.id;
    expect(copy.body.data.name).toBe("Documents");

    const children = await get(`/api/v1/folders?parentId=${newId}`);
    expect(children.body.data.map((f: any) => f.name)).toContain("Work");
  });

  it("uploads, lists, downloads, then deletes a file", async () => {
    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array([1, 2, 3, 4, 5])], "note.txt", { type: "text/plain" }),
    );
    const uploadRes = await app.handle(
      new Request("http://localhost/api/v1/folders/4/files", { method: "POST", body: form }),
    );
    expect(uploadRes.status).toBe(201);
    const uploaded = (await uploadRes.json()).data;
    expect(uploaded.name).toBe("note.txt");
    expect(uploaded.sizeBytes).toBe(5);

    const listed = await get("/api/v1/folders/4/files");
    expect(listed.body.data.map((f: any) => f.name)).toContain("note.txt");

    const download = await app.handle(
      new Request(`http://localhost/api/v1/files/${uploaded.id}/download`),
    );
    expect(download.status).toBe(200);
    expect(new Uint8Array(await download.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3, 4, 5]));

    const deleted = await send("DELETE", `/api/v1/files/${uploaded.id}`);
    expect(deleted.status).toBe(204);
  });
});

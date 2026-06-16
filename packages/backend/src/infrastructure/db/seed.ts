import { SQL } from "bun";
import { rm } from "node:fs/promises";
import { loadConfig } from "../config/env";

/**
 * Seeds a representative folder tree plus files.
 *
 * The curated tree below mirrors what a real machine might hold so the UI has
 * believable depth to navigate. Set SEED_GENERATED_FOLDERS to append a large
 * synthetic subtree for exercising pagination and search at scale.
 */

interface FileSeed {
  name: string;
  sizeBytes: number;
}

interface FolderSeed {
  name: string;
  files?: FileSeed[];
  children?: FolderSeed[];
}

const TREE: FolderSeed[] = [
  {
    name: "Documents",
    children: [
      {
        name: "Work",
        children: [
          {
            name: "Reports",
            files: [
              { name: "q1-summary.pdf", sizeBytes: 248_320 },
              { name: "q2-summary.pdf", sizeBytes: 261_904 },
              { name: "annual-review.docx", sizeBytes: 91_200 },
            ],
          },
          {
            name: "Contracts",
            files: [
              { name: "vendor-agreement.pdf", sizeBytes: 512_000 },
              { name: "nda-2026.pdf", sizeBytes: 88_064 },
            ],
          },
          { name: "Presentations", files: [{ name: "roadmap.pptx", sizeBytes: 1_840_128 }] },
        ],
      },
      {
        name: "Personal",
        children: [
          { name: "Finance", files: [{ name: "budget.xlsx", sizeBytes: 44_032 }] },
          { name: "Travel", files: [{ name: "itinerary.pdf", sizeBytes: 31_744 }] },
        ],
        files: [{ name: "notes.txt", sizeBytes: 2_048 }],
      },
    ],
  },
  {
    name: "Projects",
    children: [
      {
        name: "toku-explorer",
        children: [
          {
            name: "packages",
            children: [
              {
                name: "backend",
                children: [
                  {
                    name: "src",
                    children: [
                      { name: "domain" },
                      { name: "application" },
                      { name: "infrastructure" },
                      { name: "interfaces" },
                    ],
                    files: [{ name: "index.ts", sizeBytes: 620 }],
                  },
                ],
                files: [{ name: "package.json", sizeBytes: 740 }],
              },
              {
                name: "frontend",
                children: [
                  { name: "src", children: [{ name: "components" }, { name: "composables" }] },
                ],
                files: [{ name: "package.json", sizeBytes: 690 }],
              },
            ],
          },
        ],
        files: [
          { name: "README.md", sizeBytes: 8_192 },
          { name: "docker-compose.yml", sizeBytes: 512 },
        ],
      },
    ],
  },
  {
    name: "Pictures",
    children: [
      {
        name: "2025",
        files: [
          { name: "beach.jpg", sizeBytes: 3_407_872 },
          { name: "city.jpg", sizeBytes: 2_998_272 },
        ],
      },
      { name: "2026", files: [{ name: "spring.jpg", sizeBytes: 3_145_728 }] },
    ],
  },
  {
    name: "Music",
    children: [{ name: "Playlists", files: [{ name: "focus.m3u", sizeBytes: 1_024 }] }],
  },
  {
    name: "Downloads",
    files: [
      { name: "installer.dmg", sizeBytes: 78_643_200 },
      { name: "dataset.csv", sizeBytes: 12_582_912 },
    ],
  },
];

function mimeFor(name: string): string {
  const ext = name.slice(name.lastIndexOf(".") + 1).toLowerCase();
  const map: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    md: "text/markdown",
    ts: "text/typescript",
    json: "application/json",
    yml: "application/yaml",
    csv: "text/csv",
    jpg: "image/jpeg",
    png: "image/png",
    m3u: "audio/x-mpegurl",
    dmg: "application/x-apple-diskimage",
  };
  return map[ext] ?? "application/octet-stream";
}

async function insertFolder(sql: SQL, name: string, parentId: number | null): Promise<number> {
  const [row] = (await sql`
    INSERT INTO folders (name, parent_id) VALUES (${name}, ${parentId}) RETURNING id
  `) as Array<{ id: number }>;
  return row!.id;
}

async function insertFiles(sql: SQL, folderId: number, files: FileSeed[]): Promise<void> {
  for (const file of files) {
    await sql`
      INSERT INTO files (folder_id, name, size_bytes, mime_type)
      VALUES (${folderId}, ${file.name}, ${file.sizeBytes}, ${mimeFor(file.name)})
    `;
  }
}

async function seedNode(sql: SQL, node: FolderSeed, parentId: number | null): Promise<void> {
  const id = await insertFolder(sql, node.name, parentId);
  if (node.files?.length) await insertFiles(sql, id, node.files);
  for (const child of node.children ?? []) {
    await seedNode(sql, child, id);
  }
}

/** Append a balanced synthetic subtree containing `target` folders. */
async function seedGenerated(sql: SQL, target: number): Promise<void> {
  const breadth = 8;
  const rootId = await insertFolder(sql, "Generated", null);
  let created = 1;
  let frontier = [rootId];

  while (created < target && frontier.length > 0) {
    const next: number[] = [];
    for (const parentId of frontier) {
      for (let i = 0; i < breadth && created < target; i += 1) {
        const id = await insertFolder(sql, `folder-${created}`, parentId);
        created += 1;
        next.push(id);
      }
    }
    frontier = next;
  }
  console.log(`Generated ${created} synthetic folders`);
}

async function seed(): Promise<void> {
  const config = loadConfig();
  const sql = new SQL(config.databaseUrl);

  try {
    await sql`TRUNCATE files, folders RESTART IDENTITY CASCADE`;
    // Seeding is a full reset: drop any previously uploaded bytes so the disk
    // does not keep orphans whose database rows have just been truncated.
    await rm(config.storageDir, { recursive: true, force: true });

    for (const node of TREE) {
      await seedNode(sql, node, null);
    }

    const generated = Number(process.env.SEED_GENERATED_FOLDERS ?? 0);
    if (generated > 0) {
      await seedGenerated(sql, generated);
    }

    const folderCount = (await sql`SELECT count(*)::int AS n FROM folders`) as Array<{ n: number }>;
    const fileCount = (await sql`SELECT count(*)::int AS n FROM files`) as Array<{ n: number }>;
    console.log(`Seed complete: ${folderCount[0]?.n ?? 0} folders, ${fileCount[0]?.n ?? 0} files`);
  } finally {
    await sql.close();
  }
}

seed().catch((error) => {
  console.error("Seed failed:", error);
  process.exit(1);
});

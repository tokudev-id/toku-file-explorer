import { SQL } from "bun";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { loadConfig } from "../config/env";

/**
 * Minimal forward-only migration runner.
 *
 * Applies every *.sql file in db/migrations in lexical order, recording each in
 * a `schema_migrations` table so re-runs are no-ops. Pass --reset to drop and
 * recreate the public schema first (development convenience, never production).
 */
const MIGRATIONS_DIR = join(import.meta.dir, "../../../db/migrations");

async function migrate(): Promise<void> {
  const config = loadConfig();
  const reset = process.argv.includes("--reset");
  const sql = new SQL(config.databaseUrl);

  try {
    if (reset) {
      await sql.unsafe("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
      console.log("Reset public schema");
    }

    await sql`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name TEXT PRIMARY KEY,
        applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `;

    const files = (await readdir(MIGRATIONS_DIR)).filter((file) => file.endsWith(".sql")).sort();

    for (const file of files) {
      const already = (await sql`
        SELECT 1 FROM schema_migrations WHERE name = ${file}
      `) as unknown[];
      if (already.length > 0) {
        console.log(`Skip ${file} (already applied)`);
        continue;
      }

      const text = await Bun.file(join(MIGRATIONS_DIR, file)).text();
      await sql.unsafe(text);
      await sql`INSERT INTO schema_migrations (name) VALUES (${file})`;
      console.log(`Applied ${file}`);
    }

    console.log("Migrations complete");
  } finally {
    await sql.close();
  }
}

migrate().catch((error) => {
  console.error("Migration failed:", error);
  process.exit(1);
});

import { SQL } from "bun";

/**
 * Thin wrapper around Bun's native Postgres driver.
 *
 * Bun.SQL maintains its own connection pool, so the rest of the application
 * shares one `Database` instance and never opens connections by hand. A small
 * pool is plenty for read-heavy traffic and bounds the load each API node puts
 * on Postgres when scaling out horizontally.
 */
export class Database {
  readonly sql: SQL;

  constructor(connectionString: string, maxConnections = 10) {
    this.sql = new SQL({
      url: connectionString,
      max: maxConnections,
      idleTimeout: 30,
    });
  }

  async close(): Promise<void> {
    await this.sql.close();
  }
}

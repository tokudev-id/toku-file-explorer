import { createContainer } from "./container";
import { loadConfig } from "./infrastructure/config/env";
import { buildApp } from "./interfaces/http/app";

const config = loadConfig();
const container = createContainer(config.databaseUrl, config.storageDir);
const app = buildApp(container.folderService, container.fileService, {
  corsOrigin: config.corsOrigin,
});

app.listen(config.port);
console.log(`Infokes Explorer API listening on http://localhost:${config.port}`);
console.log(`API docs available at http://localhost:${config.port}/docs`);

async function shutdown(): Promise<void> {
  await container.database.close();
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

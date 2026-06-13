import { FileService } from "./application/file-service";
import { FolderService } from "./application/folder-service";
import { Database } from "./infrastructure/db/client";
import { PostgresFileRepository } from "./infrastructure/persistence/postgres-file-repository";
import { PostgresFolderRepository } from "./infrastructure/persistence/postgres-folder-repository";
import { DiskFileStorage } from "./infrastructure/storage/disk-file-storage";

export interface Container {
  database: Database;
  folderService: FolderService;
  fileService: FileService;
}

/**
 * Composition root: the single place where concrete implementations are wired
 * to their abstractions. Everything else receives its dependencies, so the rest
 * of the codebase never news up a repository or reaches for a global.
 */
export function createContainer(databaseUrl: string, storageDir: string): Container {
  const database = new Database(databaseUrl);
  const folderRepository = new PostgresFolderRepository(database.sql);
  const fileRepository = new PostgresFileRepository(database.sql);
  const storage = new DiskFileStorage(storageDir);

  const folderService = new FolderService(folderRepository, fileRepository, storage);
  const fileService = new FileService(fileRepository, folderRepository, storage);

  return { database, folderService, fileService };
}

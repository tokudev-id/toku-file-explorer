import type { FileItem } from "../domain/entities/file";
import { ConflictError, NotFoundError } from "../domain/errors";
import type { FileRepository } from "../domain/ports/file-repository";
import type { FolderRepository } from "../domain/ports/folder-repository";
import type { FileStorage } from "../domain/ports/file-storage";
import { normalizeName, uniqueName } from "./name-rules";

export interface UploadInput {
  folderId: number;
  fileName: string;
  mimeType: string;
  data: ArrayBuffer;
}

export interface FileDownload {
  file: FileItem;
  bytes: ArrayBuffer;
}

/**
 * File use cases. Bytes go through the FileStorage port; metadata through the
 * FileRepository. Splitting the two keeps "where the bytes live" independent of
 * "what we know about the file".
 */
export class FileService {
  constructor(
    private readonly files: FileRepository,
    private readonly folders: FolderRepository,
    private readonly storage: FileStorage,
  ) {}

  async get(id: number): Promise<FileItem> {
    return this.requireFile(id);
  }

  async upload(input: UploadInput): Promise<FileItem> {
    await this.requireFolder(input.folderId);
    const name = await uniqueName(normalizeName(input.fileName), (candidate) =>
      this.files.fileExists(input.folderId, candidate),
    );
    const storageKey = await this.storage.save(input.data, extensionOf(name));
    return this.files.create({
      folderId: input.folderId,
      name,
      sizeBytes: input.data.byteLength,
      mimeType: input.mimeType || "application/octet-stream",
      storageKey,
    });
  }

  async download(id: number): Promise<FileDownload> {
    const file = await this.requireFile(id);
    if (!file.storageKey) throw new NotFoundError("File contents", id);
    const bytes = await this.storage.read(file.storageKey);
    if (!bytes) throw new NotFoundError("File contents", id);
    return { file, bytes };
  }

  async rename(id: number, rawName: string): Promise<FileItem> {
    const name = normalizeName(rawName);
    const file = await this.requireFile(id);
    if (name === file.name) return file;
    if (await this.files.fileExists(file.folderId, name)) {
      throw new ConflictError(`A file named "${name}" already exists here`);
    }
    return this.files.rename(id, name);
  }

  async move(id: number, folderId: number): Promise<FileItem> {
    const file = await this.requireFile(id);
    if (folderId === file.folderId) return file;
    await this.requireFolder(folderId);
    if (await this.files.fileExists(folderId, file.name)) {
      throw new ConflictError(`A file named "${file.name}" already exists in the destination`);
    }
    return this.files.move(id, folderId);
  }

  async delete(id: number): Promise<void> {
    const file = await this.requireFile(id);
    if (file.storageKey) await this.storage.delete(file.storageKey);
    await this.files.delete(id);
  }

  async copy(id: number, targetFolderId: number): Promise<FileItem> {
    const file = await this.requireFile(id);
    await this.requireFolder(targetFolderId);
    const name = await uniqueName(file.name, (candidate) =>
      this.files.fileExists(targetFolderId, candidate),
    );
    const storageKey = file.storageKey ? await this.storage.copy(file.storageKey) : null;
    return this.files.create({
      folderId: targetFolderId,
      name,
      sizeBytes: file.sizeBytes,
      mimeType: file.mimeType,
      storageKey,
    });
  }

  private async requireFile(id: number): Promise<FileItem> {
    const file = await this.files.findById(id);
    if (!file) throw new NotFoundError("File", id);
    return file;
  }

  private async requireFolder(id: number): Promise<void> {
    if (!(await this.folders.findById(id))) {
      throw new NotFoundError("Folder", id);
    }
  }
}

function extensionOf(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1) : "";
}

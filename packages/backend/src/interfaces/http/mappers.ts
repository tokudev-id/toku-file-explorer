import type { FileDto, FolderDto, FolderSearchResultDto } from "@infokes/shared";
import type { Folder } from "../../domain/entities/folder";
import type { FileItem } from "../../domain/entities/file";
import type { FolderWithAncestors } from "../../application/folder-service";

/**
 * Translation between domain entities and the wire contracts. Keeping this at
 * the HTTP boundary means internal fields such as `path` and `depth` never leak
 * into the API, and the domain stays free of transport concerns.
 */

export function folderToDto(folder: Folder): FolderDto {
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    hasChildren: folder.hasChildren,
  };
}

export function fileToDto(file: FileItem): FileDto {
  return {
    id: file.id,
    folderId: file.folderId,
    name: file.name,
    sizeBytes: file.sizeBytes,
    mimeType: file.mimeType,
    createdAt: file.createdAt.toISOString(),
  };
}

export function searchResultToDto(result: FolderWithAncestors): FolderSearchResultDto {
  const segments = [...result.ancestors.map((a) => a.name), result.folder.name];
  return {
    folder: folderToDto(result.folder),
    ancestorIds: result.ancestors.map((a) => a.id),
    path: segments.join(" / "),
  };
}

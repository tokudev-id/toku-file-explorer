import { Elysia, t } from "elysia";
import type {
  CollectionResponse,
  FileDto,
  FolderContentsDto,
  FolderDto,
  FolderSearchResultDto,
  ItemResponse,
} from "@infokes/shared";
import type { FolderService } from "../../application/folder-service";
import { fileToDto, folderToDto, searchResultToDto } from "./mappers";

const DEFAULT_PAGE_SIZE = 100;

const listQuery = t.Object({
  parentId: t.Optional(t.Numeric({ minimum: 1 })),
  limit: t.Optional(t.Numeric({ minimum: 1 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

const pageQuery = t.Object({
  limit: t.Optional(t.Numeric({ minimum: 1 })),
  offset: t.Optional(t.Numeric({ minimum: 0 })),
});

const idParam = t.Object({ id: t.Numeric({ minimum: 1 }) });

// JSON bodies carry real numbers (or null for "the root"), unlike query strings.
const nullableId = t.Union([t.Number({ minimum: 1 }), t.Null()]);

/**
 * REST routes for folders, versioned under /api/v1 by the caller.
 *
 * The handlers stay thin: parse the request, delegate to the service, map the
 * result to DTOs. All business rules live in the service; all error-to-status
 * translation lives in the central error handler.
 */
export function folderRoutes(service: FolderService) {
  return (
    new Elysia({ prefix: "/folders" })
      // GET /folders            -> root folders
      // GET /folders?parentId=5 -> direct children of folder 5
      .get(
        "",
        async ({ query }): Promise<CollectionResponse<FolderDto>> => {
          const limit = query.limit ?? DEFAULT_PAGE_SIZE;
          const offset = query.offset ?? 0;
          const result = await service.listFolders(query.parentId ?? null, { limit, offset });
          return {
            data: result.items.map(folderToDto),
            meta: { total: result.total, limit, offset },
          };
        },
        { query: listQuery, detail: { summary: "List root folders or direct children" } },
      )

      // GET /folders/tree -> the complete folder structure, flat
      .get(
        "/tree",
        async (): Promise<CollectionResponse<FolderDto>> => {
          const folders = await service.getTree();
          return {
            data: folders.map(folderToDto),
            meta: { total: folders.length, limit: folders.length, offset: 0 },
          };
        },
        { detail: { summary: "Get the complete folder tree (flat, all folders)" } },
      )

      // GET /folders/search?q=term
      .get(
        "/search",
        async ({ query }): Promise<CollectionResponse<FolderSearchResultDto>> => {
          const limit = query.limit ?? 50;
          const results = await service.search(query.q, limit);
          return {
            data: results.map(searchResultToDto),
            meta: { total: results.length, limit, offset: 0 },
          };
        },
        {
          query: t.Object({
            q: t.String({ minLength: 1 }),
            limit: t.Optional(t.Numeric({ minimum: 1 })),
          }),
          detail: { summary: "Search folders by name" },
        },
      )

      // GET /folders/:id
      .get(
        "/:id",
        async ({ params }): Promise<ItemResponse<FolderDto>> => {
          const folder = await service.getFolder(params.id);
          return { data: folderToDto(folder) };
        },
        { params: idParam, detail: { summary: "Get a single folder" } },
      )

      // GET /folders/:id/contents -> subfolders and files for the right panel
      .get(
        "/:id/contents",
        async ({ params }): Promise<ItemResponse<FolderContentsDto>> => {
          const contents = await service.getContents(
            params.id,
            { limit: DEFAULT_PAGE_SIZE, offset: 0 },
            { limit: DEFAULT_PAGE_SIZE, offset: 0 },
          );
          return {
            data: {
              folder: folderToDto(contents.folder),
              folders: contents.folders.map(folderToDto),
              files: contents.files.map(fileToDto),
            },
          };
        },
        { params: idParam, detail: { summary: "Get a folder's subfolders and files" } },
      )

      // GET /folders/:id/files
      .get(
        "/:id/files",
        async ({ params, query }): Promise<CollectionResponse<FileDto>> => {
          const limit = query.limit ?? DEFAULT_PAGE_SIZE;
          const offset = query.offset ?? 0;
          const result = await service.listFiles(params.id, { limit, offset });
          return {
            data: result.items.map(fileToDto),
            meta: { total: result.total, limit, offset },
          };
        },
        { params: idParam, query: pageQuery, detail: { summary: "List files in a folder" } },
      )

      // POST /folders -> create a folder
      .post(
        "",
        async ({ body, set }): Promise<ItemResponse<FolderDto>> => {
          const folder = await service.createFolder(body.parentId ?? null, body.name);
          set.status = 201;
          return { data: folderToDto(folder) };
        },
        {
          body: t.Object({ name: t.String({ minLength: 1 }), parentId: t.Optional(nullableId) }),
          detail: { summary: "Create a folder" },
        },
      )

      // PATCH /folders/:id -> rename and/or move
      .patch(
        "/:id",
        async ({ params, body }): Promise<ItemResponse<FolderDto>> => {
          let folder = await service.getFolder(params.id);
          if (body.name !== undefined) {
            folder = await service.renameFolder(params.id, body.name);
          }
          if (body.parentId !== undefined) {
            folder = await service.moveFolder(params.id, body.parentId);
          }
          return { data: folderToDto(folder) };
        },
        {
          params: idParam,
          body: t.Object({
            name: t.Optional(t.String({ minLength: 1 })),
            parentId: t.Optional(nullableId),
          }),
          detail: { summary: "Rename and/or move a folder" },
        },
      )

      // POST /folders/:id/copy -> duplicate a folder and its subtree
      .post(
        "/:id/copy",
        async ({ params, body, set }): Promise<ItemResponse<FolderDto>> => {
          const folder = await service.copyFolder(params.id, body.targetParentId ?? null);
          set.status = 201;
          return { data: folderToDto(folder) };
        },
        {
          params: idParam,
          body: t.Object({ targetParentId: t.Optional(nullableId) }),
          detail: { summary: "Copy a folder into another folder" },
        },
      )

      // DELETE /folders/:id
      .delete(
        "/:id",
        async ({ params, set }): Promise<void> => {
          await service.deleteFolder(params.id);
          set.status = 204;
        },
        { params: idParam, detail: { summary: "Delete a folder and its contents" } },
      )
  );
}

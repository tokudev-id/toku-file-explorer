import { Elysia, t } from "elysia";
import type { FileDto, ItemResponse } from "@infokes/shared";
import type { FileService } from "../../application/file-service";
import { fileToDto } from "./mappers";

const idParam = t.Object({ id: t.Numeric({ minimum: 1 }) });

/**
 * Routes for file operations. Paths are spelled out in full (no prefix) so
 * upload can nest under /folders/:id/files while the rest live under /files.
 */
export function fileRoutes(service: FileService) {
  return (
    new Elysia()
      // POST /folders/:id/files -> upload a file (multipart form field "file")
      .post(
        "/folders/:id/files",
        async ({ params, body, set }): Promise<ItemResponse<FileDto>> => {
          const upload = body.file;
          const file = await service.upload({
            folderId: params.id,
            fileName: upload.name,
            mimeType: upload.type,
            data: await upload.arrayBuffer(),
          });
          set.status = 201;
          return { data: fileToDto(file) };
        },
        {
          params: idParam,
          body: t.Object({ file: t.File() }),
          detail: { summary: "Upload a file into a folder" },
        },
      )

      // GET /files/:id/download -> stream the stored bytes
      .get(
        "/files/:id/download",
        async ({ params, set }) => {
          const { file, bytes } = await service.download(params.id);
          set.headers["content-type"] = file.mimeType;
          set.headers["content-disposition"] =
            `attachment; filename="${encodeURIComponent(file.name)}"`;
          return new Response(bytes);
        },
        { params: idParam, detail: { summary: "Download a file" } },
      )

      // PATCH /files/:id -> rename and/or move
      .patch(
        "/files/:id",
        async ({ params, body }): Promise<ItemResponse<FileDto>> => {
          let file = await service.get(params.id);
          if (body.name !== undefined) {
            file = await service.rename(params.id, body.name);
          }
          if (body.folderId !== undefined) {
            file = await service.move(params.id, body.folderId);
          }
          return { data: fileToDto(file) };
        },
        {
          params: idParam,
          body: t.Object({
            name: t.Optional(t.String({ minLength: 1 })),
            folderId: t.Optional(t.Number({ minimum: 1 })),
          }),
          detail: { summary: "Rename and/or move a file" },
        },
      )

      // POST /files/:id/copy -> duplicate into another folder
      .post(
        "/files/:id/copy",
        async ({ params, body, set }): Promise<ItemResponse<FileDto>> => {
          const file = await service.copy(params.id, body.targetFolderId);
          set.status = 201;
          return { data: fileToDto(file) };
        },
        {
          params: idParam,
          body: t.Object({ targetFolderId: t.Number({ minimum: 1 }) }),
          detail: { summary: "Copy a file into a folder" },
        },
      )

      // DELETE /files/:id
      .delete(
        "/files/:id",
        async ({ params, set }): Promise<void> => {
          await service.delete(params.id);
          set.status = 204;
        },
        { params: idParam, detail: { summary: "Delete a file" } },
      )
  );
}

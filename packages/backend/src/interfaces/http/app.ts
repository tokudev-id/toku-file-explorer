import { Elysia } from "elysia";
import { cors } from "@elysiajs/cors";
import { swagger } from "@elysiajs/swagger";
import type { ErrorResponse } from "@infokes/shared";
import { ConflictError, DomainError, NotFoundError, ValidationError } from "../../domain/errors";
import type { FolderService } from "../../application/folder-service";
import type { FileService } from "../../application/file-service";
import { folderRoutes } from "./folder-routes";
import { fileRoutes } from "./file-routes";

export interface AppOptions {
  corsOrigin: string;
}

function errorBody(code: string, message: string): ErrorResponse {
  return { error: { code, message } };
}

/**
 * Assemble the HTTP application from an already-constructed service. Taking the
 * service as an argument (rather than building it here) keeps the wiring in the
 * composition root and lets tests inject a service backed by fakes.
 */
export function buildApp(
  folderService: FolderService,
  fileService: FileService,
  options: AppOptions,
) {
  return new Elysia()
    .use(cors({ origin: options.corsOrigin }))
    .use(
      swagger({
        path: "/docs",
        documentation: {
          info: { title: "Infokes Explorer API", version: "1.0.0" },
        },
      }),
    )
    .onError(({ code, error, set }) => {
      if (error instanceof NotFoundError) {
        set.status = 404;
        return errorBody(error.code, error.message);
      }
      if (error instanceof ConflictError) {
        set.status = 409;
        return errorBody(error.code, error.message);
      }
      if (error instanceof ValidationError) {
        set.status = 400;
        return errorBody(error.code, error.message);
      }
      if (error instanceof DomainError) {
        set.status = 400;
        return errorBody(error.code, error.message);
      }
      if (code === "VALIDATION") {
        set.status = 422;
        return errorBody("VALIDATION_ERROR", (error as Error).message);
      }
      if (code === "NOT_FOUND") {
        set.status = 404;
        return errorBody("ROUTE_NOT_FOUND", "The requested route does not exist");
      }
      set.status = 500;
      console.error("Unhandled error:", error);
      return errorBody("INTERNAL_ERROR", "An unexpected error occurred");
    })
    .get("/health", () => ({ status: "ok" }), {
      detail: { summary: "Liveness probe" },
    })
    .group("/api/v1", (app) => app.use(folderRoutes(folderService)).use(fileRoutes(fileService)));
}

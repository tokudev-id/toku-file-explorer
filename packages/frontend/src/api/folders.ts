import type {
  CollectionResponse,
  FolderContentsDto,
  FolderDto,
  FolderSearchResultDto,
  ItemResponse,
} from "@toku/shared";
import { request, toQuery } from "./client";

/**
 * Typed wrapper over the folder endpoints. Each method unwraps the response
 * envelope so callers work with plain domain shapes.
 */
export const foldersApi = {
  /** The complete folder structure, fetched once for the left panel. */
  async getTree(): Promise<FolderDto[]> {
    const res = await request<CollectionResponse<FolderDto>>("/folders/tree");
    return res.data;
  },

  /** Subfolders and files of one folder, for the right panel. */
  async getContents(id: number): Promise<FolderContentsDto> {
    const res = await request<ItemResponse<FolderContentsDto>>(`/folders/${id}/contents`);
    return res.data;
  },

  /** A page of direct subfolders (for "load more"). */
  async listChildren(
    parentId: number,
    limit: number,
    offset: number,
  ): Promise<CollectionResponse<FolderDto>> {
    return request<CollectionResponse<FolderDto>>(
      `/folders${toQuery({ parentId, limit, offset })}`,
    );
  },

  async search(query: string): Promise<FolderSearchResultDto[]> {
    const res = await request<CollectionResponse<FolderSearchResultDto>>(
      `/folders/search${toQuery({ q: query })}`,
    );
    return res.data;
  },

  async create(parentId: number | null, name: string): Promise<FolderDto> {
    const res = await request<ItemResponse<FolderDto>>("/folders", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parentId, name }),
    });
    return res.data;
  },

  async rename(id: number, name: string): Promise<FolderDto> {
    const res = await request<ItemResponse<FolderDto>>(`/folders/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    return res.data;
  },

  async move(id: number, parentId: number | null): Promise<FolderDto> {
    const res = await request<ItemResponse<FolderDto>>(`/folders/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ parentId }),
    });
    return res.data;
  },

  async copy(id: number, targetParentId: number | null): Promise<FolderDto> {
    const res = await request<ItemResponse<FolderDto>>(`/folders/${id}/copy`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetParentId }),
    });
    return res.data;
  },

  async remove(id: number): Promise<void> {
    await request<void>(`/folders/${id}`, { method: "DELETE" });
  },
};

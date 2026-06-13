import type { FileDto, ItemResponse } from "@infokes/shared";
import { API_BASE_URL, request } from "./client";

/** Typed wrapper over the file endpoints. */
export const filesApi = {
  async upload(folderId: number, file: File): Promise<FileDto> {
    const form = new FormData();
    form.append("file", file);
    const res = await request<ItemResponse<FileDto>>(`/folders/${folderId}/files`, {
      method: "POST",
      body: form,
    });
    return res.data;
  },

  async rename(id: number, name: string): Promise<FileDto> {
    const res = await request<ItemResponse<FileDto>>(`/files/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name }),
    });
    return res.data;
  },

  async move(id: number, folderId: number): Promise<FileDto> {
    const res = await request<ItemResponse<FileDto>>(`/files/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ folderId }),
    });
    return res.data;
  },

  async copy(id: number, targetFolderId: number): Promise<FileDto> {
    const res = await request<ItemResponse<FileDto>>(`/files/${id}/copy`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ targetFolderId }),
    });
    return res.data;
  },

  async remove(id: number): Promise<void> {
    await request<void>(`/files/${id}`, { method: "DELETE" });
  },

  /** Direct URL to stream a file's bytes (used for download links). */
  downloadUrl(id: number): string {
    return `${API_BASE_URL}/files/${id}/download`;
  },
};

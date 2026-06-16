import { ref, watch, type Ref } from "vue";
import type { FolderContentsDto } from "@toku/shared";
import { foldersApi } from "@/api/folders";
import { filesApi } from "@/api/files";
import { ApiError } from "@/api/client";

const PAGE = 100;

/**
 * Loads the contents of whichever folder is currently selected, and supports
 * incremental "load more" for folders that hold thousands of children. The
 * initial page comes from the combined contents endpoint; further pages are
 * fetched per collection with an offset and appended.
 */
export function useFolderContents(selectedId: Ref<number | null>) {
  const contents = ref<FolderContentsDto | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);
  const hasMoreFolders = ref(false);
  const hasMoreFiles = ref(false);

  async function load(id: number | null): Promise<void> {
    if (id === null) {
      contents.value = null;
      hasMoreFolders.value = false;
      hasMoreFiles.value = false;
      return;
    }
    loading.value = true;
    error.value = null;
    try {
      const data = await foldersApi.getContents(id);
      contents.value = data;
      hasMoreFolders.value = data.folders.length >= PAGE;
      hasMoreFiles.value = data.files.length >= PAGE;
    } catch (cause) {
      contents.value = null;
      error.value = cause instanceof ApiError ? cause.message : "Could not load folder";
    } finally {
      loading.value = false;
    }
  }

  async function loadMoreFolders(): Promise<void> {
    const current = contents.value;
    if (!current) return;
    const res = await foldersApi.listChildren(current.folder.id, PAGE, current.folders.length);
    contents.value = { ...current, folders: [...current.folders, ...res.data] };
    hasMoreFolders.value = res.data.length >= PAGE;
  }

  async function loadMoreFiles(): Promise<void> {
    const current = contents.value;
    if (!current) return;
    const res = await filesApi.list(current.folder.id, PAGE, current.files.length);
    contents.value = { ...current, files: [...current.files, ...res.data] };
    hasMoreFiles.value = res.data.length >= PAGE;
  }

  watch(selectedId, (id) => void load(id), { immediate: true });

  /** Re-fetch the currently selected folder after a mutation. */
  function refresh(): Promise<void> {
    return load(selectedId.value);
  }

  return {
    contents,
    loading,
    error,
    hasMoreFolders,
    hasMoreFiles,
    refresh,
    loadMoreFolders,
    loadMoreFiles,
  };
}

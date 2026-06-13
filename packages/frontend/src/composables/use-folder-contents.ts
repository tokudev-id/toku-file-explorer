import { ref, watch, type Ref } from "vue";
import type { FolderContentsDto } from "@infokes/shared";
import { foldersApi } from "@/api/folders";
import { ApiError } from "@/api/client";

/**
 * Loads the contents of whichever folder is currently selected. Reacts to the
 * shared selection ref so the right panel and the tree stay in lock-step
 * without either knowing about the other.
 */
export function useFolderContents(selectedId: Ref<number | null>) {
  const contents = ref<FolderContentsDto | null>(null);
  const loading = ref(false);
  const error = ref<string | null>(null);

  async function load(id: number | null): Promise<void> {
    if (id === null) {
      contents.value = null;
      return;
    }
    loading.value = true;
    error.value = null;
    try {
      contents.value = await foldersApi.getContents(id);
    } catch (cause) {
      contents.value = null;
      error.value = cause instanceof ApiError ? cause.message : "Could not load folder";
    } finally {
      loading.value = false;
    }
  }

  watch(selectedId, (id) => void load(id), { immediate: true });

  /** Re-fetch the currently selected folder after a mutation. */
  function refresh(): Promise<void> {
    return load(selectedId.value);
  }

  return { contents, loading, error, refresh };
}

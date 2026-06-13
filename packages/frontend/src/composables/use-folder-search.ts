import { ref, watch } from "vue";
import type { FolderSearchResultDto } from "@infokes/shared";
import { foldersApi } from "@/api/folders";
import { ApiError } from "@/api/client";

const DEBOUNCE_MS = 250;
const MIN_QUERY_LENGTH = 1;

/**
 * Debounced folder search. Keeps the input responsive while avoiding a request
 * per keystroke, and ignores out-of-order responses so a slow earlier query
 * cannot overwrite the results of a newer one.
 */
export function useFolderSearch() {
  const query = ref("");
  const results = ref<FolderSearchResultDto[]>([]);
  const loading = ref(false);
  const error = ref<string | null>(null);

  let timer: ReturnType<typeof setTimeout> | null = null;
  let latestRequest = 0;

  async function run(term: string): Promise<void> {
    const requestId = ++latestRequest;
    loading.value = true;
    error.value = null;
    try {
      const found = await foldersApi.search(term);
      if (requestId === latestRequest) {
        results.value = found;
      }
    } catch (cause) {
      if (requestId === latestRequest) {
        error.value = cause instanceof ApiError ? cause.message : "Search failed";
        results.value = [];
      }
    } finally {
      if (requestId === latestRequest) {
        loading.value = false;
      }
    }
  }

  function clear(): void {
    query.value = "";
    results.value = [];
    error.value = null;
    loading.value = false;
  }

  watch(query, (value) => {
    const term = value.trim();
    if (timer) clearTimeout(timer);
    if (term.length < MIN_QUERY_LENGTH) {
      results.value = [];
      loading.value = false;
      return;
    }
    timer = setTimeout(() => void run(term), DEBOUNCE_MS);
  });

  return { query, results, loading, error, clear };
}

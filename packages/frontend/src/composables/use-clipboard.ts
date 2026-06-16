import { computed, ref } from "vue";

export type ClipboardKind = "folder" | "file";
export type ClipboardMode = "copy" | "cut";

export interface ClipboardItem {
  kind: ClipboardKind;
  id: number;
  name: string;
}

/**
 * Holds the pending copy/cut selection (one or many items) until it is pasted.
 * A single mode applies to the whole batch.
 */
export function useClipboard() {
  const items = ref<ClipboardItem[]>([]);
  const mode = ref<ClipboardMode>("copy");

  const hasEntry = computed(() => items.value.length > 0);
  const count = computed(() => items.value.length);

  function copy(next: ClipboardItem[]): void {
    items.value = [...next];
    mode.value = "copy";
  }

  function cut(next: ClipboardItem[]): void {
    items.value = [...next];
    mode.value = "cut";
  }

  function clear(): void {
    items.value = [];
  }

  return { items, mode, hasEntry, count, copy, cut, clear };
}

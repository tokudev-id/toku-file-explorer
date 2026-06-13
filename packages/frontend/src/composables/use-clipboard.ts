import { computed, ref } from "vue";

export type ClipboardKind = "folder" | "file";
export type ClipboardMode = "copy" | "cut";

export interface ClipboardEntry {
  kind: ClipboardKind;
  id: number;
  name: string;
  mode: ClipboardMode;
}

/** Holds the pending copy/cut selection until it is pasted somewhere. */
export function useClipboard() {
  const entry = ref<ClipboardEntry | null>(null);
  const hasEntry = computed(() => entry.value !== null);

  function copy(kind: ClipboardKind, id: number, name: string): void {
    entry.value = { kind, id, name, mode: "copy" };
  }

  function cut(kind: ClipboardKind, id: number, name: string): void {
    entry.value = { kind, id, name, mode: "cut" };
  }

  function clear(): void {
    entry.value = null;
  }

  return { entry, hasEntry, copy, cut, clear };
}

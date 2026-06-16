<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { NButton } from "naive-ui";
import type { FileDto } from "@toku/shared";
import { filesApi } from "@/api/files";
import { formatBytes } from "@/utils/format";

const props = defineProps<{ show: boolean; file: FileDto | null }>();
const emit = defineEmits<{ "update:show": [value: boolean] }>();

const url = computed(() => (props.file ? filesApi.downloadUrl(props.file.id) : ""));

const IMAGE_EXT = ["png", "jpg", "jpeg", "gif", "webp", "svg", "bmp"];
const TEXT_EXT = ["txt", "md", "csv", "log", "ts", "js", "css", "html", "xml", "yml", "yaml"];

const extension = computed(() => {
  const name = props.file?.name ?? "";
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
});

// JSON is recognised by mime or extension, since uploads may carry a generic
// content type. It is rendered as pretty-printed text.
const isJson = computed(
  () => props.file?.mimeType === "application/json" || extension.value === "json",
);

type Kind = "image" | "pdf" | "text" | "other";
const kind = computed<Kind>(() => {
  const mime = props.file?.mimeType ?? "";
  const ext = extension.value;
  if (mime.startsWith("image/") || IMAGE_EXT.includes(ext)) return "image";
  if (mime === "application/pdf" || ext === "pdf") return "pdf";
  if (isJson.value || mime.startsWith("text/") || TEXT_EXT.includes(ext)) return "text";
  return "other";
});

const text = ref("");
const loading = ref(false);
const failed = ref(false);

const displayText = computed(() => {
  if (!isJson.value) return text.value;
  try {
    return JSON.stringify(JSON.parse(text.value), null, 2);
  } catch {
    return text.value;
  }
});

// Load text content (or reset) whenever the viewer opens on a new file.
watch(
  () => [props.show, props.file?.id] as const,
  async () => {
    text.value = "";
    failed.value = false;
    if (!props.show || !props.file || kind.value !== "text") return;
    loading.value = true;
    try {
      const response = await fetch(url.value);
      if (!response.ok) throw new Error("not ok");
      text.value = await response.text();
    } catch {
      failed.value = true;
    } finally {
      loading.value = false;
    }
  },
  { immediate: true },
);

function close(): void {
  emit("update:show", false);
}

function download(): void {
  if (url.value) window.open(url.value, "_blank");
}
</script>

<template>
  <div v-if="show && file" class="viewer-overlay" @click.self="close">
    <div class="viewer" data-testid="file-viewer">
      <header class="viewer-header">
        <div class="viewer-meta">
          <span class="viewer-name">{{ file.name }}</span>
          <span class="viewer-sub">{{ formatBytes(file.sizeBytes) }} · {{ file.mimeType }}</span>
        </div>
        <div class="viewer-actions">
          <NButton size="small" data-testid="viewer-download" @click="download">Download</NButton>
          <NButton size="small" data-testid="viewer-close" @click="close">Close</NButton>
        </div>
      </header>

      <div class="viewer-body">
        <img
          v-if="kind === 'image'"
          :src="url"
          :alt="file.name"
          class="viewer-image"
          @error="failed = true"
        />
        <iframe
          v-else-if="kind === 'pdf'"
          :src="url"
          class="viewer-frame"
          :title="file.name"
          data-testid="viewer-pdf"
        />
        <pre
          v-else-if="kind === 'text' && !failed && !loading"
          class="viewer-text"
          data-testid="viewer-text"
          >{{ displayText }}</pre
        >
        <p v-else-if="kind === 'text' && loading" class="viewer-note">Loading…</p>

        <p v-if="failed" class="viewer-note">
          No preview available — this file has no stored content yet. Try uploading a file, or use
          Download.
        </p>
        <p v-else-if="kind === 'other'" class="viewer-note">
          No inline preview for this file type. Use Download to open it.
        </p>
      </div>
    </div>
  </div>
</template>

<style scoped>
.viewer-overlay {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.4);
}

.viewer {
  width: 720px;
  max-width: 92vw;
  height: 70vh;
  display: flex;
  flex-direction: column;
  background: var(--panel);
  border-radius: 10px;
  overflow: hidden;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
}

.viewer-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--border);
}

.viewer-meta {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.viewer-name {
  font-weight: 600;
  font-size: 14px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.viewer-sub {
  font-size: 12px;
  color: var(--text-muted);
}

.viewer-actions {
  display: flex;
  gap: 8px;
  flex: none;
}

.viewer-body {
  flex: 1;
  overflow: auto;
  padding: 16px;
  display: flex;
  background: var(--bg);
}

.viewer-image {
  margin: auto;
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.viewer-frame {
  width: 100%;
  height: 100%;
  border: none;
}

.viewer-text {
  margin: 0;
  width: 100%;
  white-space: pre-wrap;
  word-break: break-word;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 13px;
  color: var(--text);
}

.viewer-note {
  margin: auto;
  color: var(--text-muted);
  font-size: 13px;
  text-align: center;
  max-width: 360px;
}
</style>

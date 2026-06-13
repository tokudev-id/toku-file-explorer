<script setup lang="ts">
type IconName = "chevron" | "folder" | "folder-open" | "file";

defineProps<{ name: IconName; size?: number }>();

const paths: Record<IconName, string[]> = {
  chevron: ["M9 6l6 6-6 6"],
  folder: ["M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"],
  "folder-open": [
    "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v1H3V7z",
    "M3 10h18l-2 9a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1l-2-9z",
  ],
  file: ["M6 2h7l5 5v13a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z", "M13 2v5h5"],
};
</script>

<template>
  <svg
    :width="size ?? 16"
    :height="size ?? 16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.8"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(d, index) in paths[name]" :key="index" :d="d" />
  </svg>
</template>

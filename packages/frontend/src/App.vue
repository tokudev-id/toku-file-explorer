<script setup lang="ts">
import { computed, provide, ref } from "vue";
import { NConfigProvider, NMessageProvider, darkTheme } from "naive-ui";
import ExplorerLayout from "@/components/explorer/ExplorerLayout.vue";
import { ThemeKey } from "@/composables/theme";

const STORAGE_KEY = "toku-theme";
const isDark = ref(localStorage.getItem(STORAGE_KEY) === "dark");

function toggle(): void {
  isDark.value = !isDark.value;
  localStorage.setItem(STORAGE_KEY, isDark.value ? "dark" : "light");
}

provide(ThemeKey, { isDark, toggle });

const naiveTheme = computed(() => (isDark.value ? darkTheme : null));
</script>

<template>
  <NConfigProvider :theme="naiveTheme">
    <NMessageProvider>
      <div class="app-root" :class="{ dark: isDark }">
        <ExplorerLayout />
      </div>
    </NMessageProvider>
  </NConfigProvider>
</template>

<style scoped>
.app-root {
  height: 100%;
}
</style>

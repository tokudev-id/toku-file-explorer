<script setup lang="ts">
import { NConfigProvider, NMessageProvider } from "naive-ui";
import ExplorerLayout from "@/components/explorer/ExplorerLayout.vue";
</script>

<template>
  <NConfigProvider>
    <NMessageProvider>
      <ExplorerLayout />
    </NMessageProvider>
  </NConfigProvider>
</template>

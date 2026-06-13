<script setup lang="ts">
export interface Crumb {
  id: number;
  name: string;
}

defineOptions({ name: "FolderBreadcrumb" });

defineProps<{ items: Crumb[] }>();
const emit = defineEmits<{ navigate: [id: number] }>();
</script>

<template>
  <nav class="breadcrumb" aria-label="Breadcrumb" data-testid="breadcrumb">
    <template v-for="(crumb, index) in items" :key="crumb.id">
      <button
        v-if="index < items.length - 1"
        type="button"
        class="crumb crumb--link"
        data-testid="crumb"
        @click="emit('navigate', crumb.id)"
      >
        {{ crumb.name }}
      </button>
      <span v-else class="crumb crumb--current" data-testid="crumb">{{ crumb.name }}</span>
      <span v-if="index < items.length - 1" class="crumb-sep" aria-hidden="true">/</span>
    </template>
  </nav>
</template>

<style scoped>
.breadcrumb {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  min-width: 0;
}

.crumb {
  font-size: 14px;
  border: none;
  background: transparent;
  padding: 2px 4px;
  border-radius: 4px;
  color: var(--text-muted);
}

.crumb--link {
  cursor: pointer;
}

.crumb--link:hover {
  background: var(--row-hover);
  color: var(--text);
}

.crumb--current {
  color: var(--text);
  font-weight: 600;
}

.crumb-sep {
  color: var(--text-muted);
  font-size: 12px;
}
</style>

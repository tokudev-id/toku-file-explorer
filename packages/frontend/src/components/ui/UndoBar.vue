<script setup lang="ts">
import { NButton } from "naive-ui";

defineProps<{ show: boolean; message: string }>();
const emit = defineEmits<{ undo: []; dismiss: [] }>();
</script>

<template>
  <transition name="undo-fade">
    <div v-if="show" class="undo-bar" data-testid="undo-bar">
      <span class="undo-message">{{ message }}</span>
      <NButton size="tiny" data-testid="undo-action" @click="emit('undo')">Undo</NButton>
      <button class="undo-dismiss" aria-label="Dismiss" @click="emit('dismiss')">×</button>
    </div>
  </transition>
</template>

<style scoped>
.undo-bar {
  position: fixed;
  left: 50%;
  bottom: 24px;
  transform: translateX(-50%);
  z-index: 120;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 14px;
  background: #2b2f36;
  color: #fff;
  border-radius: 8px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.3);
  font-size: 13px;
}

.undo-dismiss {
  border: none;
  background: transparent;
  color: #cbd2da;
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
}

.undo-fade-enter-active,
.undo-fade-leave-active {
  transition: opacity 0.18s ease;
}

.undo-fade-enter-from,
.undo-fade-leave-to {
  opacity: 0;
}
</style>

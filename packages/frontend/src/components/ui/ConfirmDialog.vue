<script setup lang="ts">
import { NButton } from "naive-ui";

defineProps<{ show: boolean; title: string; message: string; confirmText?: string }>();
const emit = defineEmits<{ confirm: []; "update:show": [value: boolean] }>();

function cancel(): void {
  emit("update:show", false);
}

function confirm(): void {
  emit("confirm");
  emit("update:show", false);
}
</script>

<template>
  <div v-if="show" class="confirm-overlay" data-testid="confirm-dialog" @click.self="cancel">
    <div class="confirm">
      <h3 class="confirm-title">{{ title }}</h3>
      <p class="confirm-message">{{ message }}</p>
      <div class="confirm-actions">
        <NButton size="small" data-testid="confirm-cancel" @click="cancel">Cancel</NButton>
        <NButton size="small" type="error" data-testid="confirm-ok" @click="confirm">
          {{ confirmText ?? "Delete" }}
        </NButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.confirm-overlay {
  position: fixed;
  inset: 0;
  z-index: 110;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(0, 0, 0, 0.4);
}

.confirm {
  width: 380px;
  max-width: 90vw;
  padding: 20px;
  background: var(--panel);
  border-radius: 10px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.25);
}

.confirm-title {
  margin: 0 0 8px;
  font-size: 15px;
}

.confirm-message {
  margin: 0;
  font-size: 13px;
  color: var(--text-muted);
}

.confirm-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 18px;
}
</style>

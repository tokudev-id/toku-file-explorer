<script setup lang="ts">
import { nextTick, ref, watch } from "vue";
import { NButton, NInput, NModal } from "naive-ui";

const props = defineProps<{
  show: boolean;
  title: string;
  placeholder?: string;
  initial?: string;
  confirmText?: string;
}>();

const emit = defineEmits<{ submit: [name: string]; "update:show": [value: boolean] }>();

const value = ref("");
const input = ref<InstanceType<typeof NInput> | null>(null);

watch(
  () => props.show,
  (open) => {
    if (open) {
      value.value = props.initial ?? "";
      void nextTick(() => input.value?.focus());
    }
  },
);

function confirm(): void {
  const name = value.value.trim();
  if (name.length === 0) return;
  emit("submit", name);
  emit("update:show", false);
}
</script>

<template>
  <NModal :show="show" @update:show="(value: boolean) => emit('update:show', value)">
    <div class="name-modal" data-testid="name-modal">
      <h3 class="name-modal-title">{{ title }}</h3>
      <NInput
        ref="input"
        v-model:value="value"
        :placeholder="placeholder"
        @keydown.enter.prevent.stop="confirm"
      />
      <div class="name-modal-actions">
        <NButton size="small" @click="emit('update:show', false)">Cancel</NButton>
        <NButton size="small" type="primary" @click="confirm">{{ confirmText ?? "OK" }}</NButton>
      </div>
    </div>
  </NModal>
</template>

<style scoped>
.name-modal {
  width: 360px;
  max-width: 90vw;
  padding: 18px;
  background: var(--panel);
  border-radius: 10px;
  box-shadow: 0 12px 40px rgba(0, 0, 0, 0.2);
}

.name-modal-title {
  margin: 0 0 12px;
  font-size: 15px;
}

.name-modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
</style>

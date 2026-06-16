import type { InjectionKey, Ref } from "vue";

export interface ThemeController {
  isDark: Ref<boolean>;
  toggle: () => void;
}

export const ThemeKey: InjectionKey<ThemeController> = Symbol("Theme");

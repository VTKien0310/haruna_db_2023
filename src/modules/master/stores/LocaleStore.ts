import { defineStore } from "pinia";
import { ref } from "vue";
import { DEFAULT_LANGUAGE, type LanguageId } from "../LocaleEntities";

export const useLocaleStore = defineStore("locale", () => {
  const languageId = ref<LanguageId>(DEFAULT_LANGUAGE);
  return { languageId };
});

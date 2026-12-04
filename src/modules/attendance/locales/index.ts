import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const t = createLocaleResolver<
  LocaleKeyOf<typeof en>,
  "en" | "vi" | "ja"
>({ en, vi, ja }, "en", {
  getActiveLocale: () => useLocaleStore().languageId,
});

import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
  type SameLocaleShape,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const localizationLocales = {
  en,
  vi,
  ja,
} as const satisfies Record<string, SameLocaleShape<typeof en>>;

export type LocalizationLocale = keyof typeof localizationLocales;
export type LocalizationMessageKey = LocaleKeyOf<typeof en>;

export const t = createLocaleResolver<
  LocalizationMessageKey,
  LocalizationLocale
>(localizationLocales, "en", {
  getActiveLocale: () => useLocaleStore().languageId as LocalizationLocale,
});

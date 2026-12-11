import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
  type SameLocaleShape,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const utilityLocales = {
  en,
  vi,
  ja,
} as const satisfies Record<string, SameLocaleShape<typeof en>>;

export type UtilityLocale = keyof typeof utilityLocales;
export type UtilityMessageKey = LocaleKeyOf<typeof en>;

export const t = createLocaleResolver<UtilityMessageKey, UtilityLocale>(
  utilityLocales,
  "en",
  {
    getActiveLocale: () => useLocaleStore().languageId as UtilityLocale,
  },
);

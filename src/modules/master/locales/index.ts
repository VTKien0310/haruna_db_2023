import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
  type SameLocaleShape,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const masterLocales = {
  en,
  vi,
  ja,
} as const satisfies Record<string, SameLocaleShape<typeof en>>;

export type MasterLocale = keyof typeof masterLocales;
export type MasterMessageKey = LocaleKeyOf<typeof en>;

export const t = createLocaleResolver<MasterMessageKey, MasterLocale>(
  masterLocales,
  "en",
  {
    getActiveLocale: () => useLocaleStore().languageId as MasterLocale,
  },
);

import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
  type SameLocaleShape,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const timezoneLocales = {
  en,
  vi,
  ja,
} as const satisfies Record<string, SameLocaleShape<typeof en>>;

export type TimezoneLocale = keyof typeof timezoneLocales;
export type TimezoneMessageKey = LocaleKeyOf<typeof en>;

export const t = createLocaleResolver<TimezoneMessageKey, TimezoneLocale>(
  timezoneLocales,
  "en",
  {
    getActiveLocale: () => useLocaleStore().languageId as TimezoneLocale,
  },
);

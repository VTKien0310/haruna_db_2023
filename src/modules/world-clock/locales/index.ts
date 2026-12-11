import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
  type SameLocaleShape,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const worldClockLocales = {
  en,
  vi,
  ja,
} as const satisfies Record<string, SameLocaleShape<typeof en>>;

export type WorldClockLocale = keyof typeof worldClockLocales;
export type WorldClockMessageKey = LocaleKeyOf<typeof en>;

export const t = createLocaleResolver<WorldClockMessageKey, WorldClockLocale>(
  worldClockLocales,
  "en",
  {
    getActiveLocale: () => useLocaleStore().languageId as WorldClockLocale,
  },
);

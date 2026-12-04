import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
  type SameLocaleShape,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const authLocales = {
  en,
  vi,
  ja,
} as const satisfies Record<string, SameLocaleShape<typeof en>>;

export type AuthLocale = keyof typeof authLocales;
export type AuthMessageKey = LocaleKeyOf<typeof en>;

export const t = createLocaleResolver<AuthMessageKey, AuthLocale>(
  authLocales,
  "en",
  {
    getActiveLocale: () => useLocaleStore().languageId as AuthLocale,
  },
);

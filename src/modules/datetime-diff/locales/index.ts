import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
  type SameLocaleShape,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const datetimeDiffLocales = {
  en,
  vi,
  ja,
} as const satisfies Record<string, SameLocaleShape<typeof en>>;

export type DatetimeDiffLocale = keyof typeof datetimeDiffLocales;
export type DatetimeDiffMessageKey = LocaleKeyOf<typeof en>;

export const t = createLocaleResolver<
  DatetimeDiffMessageKey,
  DatetimeDiffLocale
>(datetimeDiffLocales, "en", {
  getActiveLocale: () => useLocaleStore().languageId as DatetimeDiffLocale,
});

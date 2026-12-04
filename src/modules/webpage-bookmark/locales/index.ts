import en from "./en.json";
import vi from "./vi.json";
import ja from "./ja.json";
import {
  createLocaleResolver,
  type LocaleKeyOf,
  type SameLocaleShape,
} from "@/libs/locales/LocaleResolver";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";

export const webpageBookmarkLocales = {
  en,
  vi,
  ja,
} as const satisfies Record<string, SameLocaleShape<typeof en>>;

export type WebpageBookmarkLocale = keyof typeof webpageBookmarkLocales;
export type WebpageBookmarkMessageKey = LocaleKeyOf<typeof en>;

export const t = createLocaleResolver<
  WebpageBookmarkMessageKey,
  WebpageBookmarkLocale
>(webpageBookmarkLocales, "en", {
  getActiveLocale: () => useLocaleStore().languageId as WebpageBookmarkLocale,
});

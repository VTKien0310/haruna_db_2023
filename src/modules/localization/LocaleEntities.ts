/**
 * Available UI languages and their browser-facing metadata.
 *
 * Per-device preference: each installation stores its own selection in
 * localStorage, so the same user can hold different languages on different
 * devices. IDs stay stable so existing preferences survive rebuilds.
 */

type SupportedLanguageId = "en" | "vi" | "ja";

export interface LanguageOption {
  id: SupportedLanguageId;
  label: string;
  htmlLang: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  {
    id: "en",
    label: "English",
    htmlLang: "en",
  },
  {
    id: "vi",
    label: "Tiếng Việt",
    htmlLang: "vi",
  },
  {
    id: "ja",
    label: "日本語",
    htmlLang: "ja",
  },
];

export type LanguageId = SupportedLanguageId;
export const DEFAULT_LANGUAGE: LanguageId = "en";
export const LOCALE_STORAGE_KEY = "haruna-language";

export function isLanguageId(value: unknown): value is LanguageId {
  return LANGUAGE_OPTIONS.some((option) => option.id === value);
}

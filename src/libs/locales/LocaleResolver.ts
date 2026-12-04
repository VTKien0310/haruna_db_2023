/**
 * Shared machinery for module-local DIY translations.
 *
 * Each module owns a `locales/` directory with one JSON file per locale,
 * grouped into top-level sections (e.g. `messages`, `elements`). This helper
 * provides dot-path key typing and resolution so call sites read
 * `t("messages.loginFailed")` with full type safety.
 */

type LocaleLeaf = string;
type LocaleSection = { [key: string]: LocaleLeaf | LocaleSection };

/** Recursively flattens nested locale shapes into dot-path keys. */
export type LocaleKeyOf<T> = {
  [K in keyof T & string]: T[K] extends LocaleLeaf
    ? K
    : T[K] extends LocaleSection
      ? `${K}.${LocaleKeyOf<T[K]>}`
      : never;
}[keyof T & string];

/** Constrains sibling locales to the exact key/value-type shape of the base. */
export type SameLocaleShape<T> = {
  [K in keyof T]: T[K] extends LocaleLeaf ? LocaleLeaf : SameLocaleShape<T[K]>;
};

export type LocaleParams = Record<string, string | number>;

/**
 * Optional runtime hook that supplies the active locale for each `t()` call.
 * Implementations typically read from a reactive Pinia ref so templates
 * re-render when the user changes language.
 */
export interface LocaleRuntime<Locale extends string> {
  getActiveLocale(): Locale;
}

function resolvePath(
  node: LocaleSection,
  dotPath: string,
): LocaleLeaf | undefined {
  let current: LocaleLeaf | LocaleSection | undefined = node;
  for (const segment of dotPath.split(".")) {
    if (typeof current !== "object" || current === null) {
      return undefined;
    }
    current = current[segment];
  }
  return typeof current === "string" ? current : undefined;
}

/**
 * Builds a typed `t()` for one module's locale map. Unresolvable keys fall
 * back to returning the key itself so a missing translation is visible in UI
 * instead of crashing rendering.
 *
 * Resolution order:
 * 1. explicit `locale` argument (always wins, even with a runtime);
 * 2. `runtime.getActiveLocale()` when provided;
 * 3. `defaultLocale`.
 *
 * Reading the active locale from `runtime` inside the call keeps Vue's
 * reactivity engaged so templates re-render on locale changes.
 */
export function createLocaleResolver<Key extends string, Locale extends string>(
  locales: Record<Locale, LocaleSection>,
  defaultLocale: Locale,
  runtime?: LocaleRuntime<Locale>,
) {
  return function t(
    key: string,
    params: LocaleParams = {},
    locale?: Locale,
  ): string {
    const active = locale ?? runtime?.getActiveLocale() ?? defaultLocale;
    const message = resolvePath(locales[active], key) ?? key;
    return Object.entries(params).reduce<string>(
      (resolved, [name, value]) =>
        resolved.replaceAll(`{${name}}`, String(value)),
      message,
    );
  };
}

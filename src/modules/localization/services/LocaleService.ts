import {
  DEFAULT_LANGUAGE,
  isLanguageId,
  LANGUAGE_OPTIONS,
  LOCALE_STORAGE_KEY,
  type LanguageId,
} from "../LocaleEntities";
import { t } from "../locales";
import { useLocaleStore } from "../stores/LocaleStore";

export class LocaleService {
  private readonly store = useLocaleStore();

  constructor(
    private readonly document: Document,
    private readonly storage: () => Pick<Storage, "getItem" | "setItem">,
    private readonly notifySaveFailure: (message: string) => void = () => {},
  ) {}

  initialize(): void {
    let languageId: LanguageId = DEFAULT_LANGUAGE;
    try {
      const saved = this.storage().getItem(LOCALE_STORAGE_KEY);
      if (isLanguageId(saved)) languageId = saved;
    } catch {
      // Storage may be disabled; the application still has a usable language.
    }
    this.apply(languageId);
  }

  async select(value: string): Promise<void> {
    if (!isLanguageId(value)) return;
    this.apply(value);
    try {
      this.storage().setItem(LOCALE_STORAGE_KEY, value);
    } catch {
      this.notifySaveFailure(t("messages.languageSaveFailed"));
    }
  }

  private apply(languageId: LanguageId): void {
    const option = LANGUAGE_OPTIONS.find(
      (candidate) => candidate.id === languageId,
    )!;
    this.store.languageId = languageId;
    this.document.documentElement.lang = option.htmlLang;
  }
}

import { afterEach, describe, expect, it, vi } from "vitest";
import { LocaleService } from "@/modules/localization/services/LocaleService";
import {
  LANGUAGE_OPTIONS,
  LOCALE_STORAGE_KEY,
} from "@/modules/localization/LocaleEntities";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";
import { t } from "@/modules/localization/locales";

afterEach(() => {
  document.documentElement.removeAttribute("lang");
});

describe("LocaleService", () => {
  it.each([null, "invalid", "__proto__", "Tiếng Việt"])(
    "defaults to English for preference %j",
    (value) => {
      const storage = { getItem: vi.fn(() => value), setItem: vi.fn() };
      new LocaleService(document, () => storage).initialize();
      expect(useLocaleStore().languageId).toBe("en");
      expect(document.documentElement.lang).toBe("en");
      expect(storage.setItem).not.toHaveBeenCalled();
    },
  );

  it.each(LANGUAGE_OPTIONS)(
    "restores $id and updates the html lang",
    (option) => {
      localStorage.setItem(LOCALE_STORAGE_KEY, option.id);
      new LocaleService(document, () => localStorage).initialize();
      expect(useLocaleStore().languageId).toBe(option.id);
      expect(document.documentElement.lang).toBe(option.htmlLang);
    },
  );

  it.each(LANGUAGE_OPTIONS)(
    "applies and persists $id immediately",
    async (option) => {
      const service = new LocaleService(document, () => localStorage);
      service.initialize();
      await service.select(option.id);
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe(option.id);
      expect(useLocaleStore().languageId).toBe(option.id);
      expect(document.documentElement.lang).toBe(option.htmlLang);
      service.initialize();
      expect(useLocaleStore().languageId).toBe(option.id);
    },
  );

  it("retains the current selection when passed an unknown id", async () => {
    const service = new LocaleService(document, () => localStorage);
    await service.select("vi");
    await service.select("system");
    expect(useLocaleStore().languageId).toBe("vi");
    expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("vi");
    expect(document.documentElement.lang).toBe("vi");
  });

  it("uses the default when accessing storage is blocked and notifies only on saving", async () => {
    const notify = vi.fn();
    const service = new LocaleService(
      document,
      () => {
        throw new DOMException("Blocked", "SecurityError");
      },
      notify,
    );
    service.initialize();
    expect(useLocaleStore().languageId).toBe("en");
    expect(notify).not.toHaveBeenCalled();
    await service.select("ja");
    expect(useLocaleStore().languageId).toBe("ja");
    expect(document.documentElement.lang).toBe("ja");
    expect(notify).toHaveBeenCalledWith(t("messages.languageSaveFailed"));
  });

  it("keeps a selection in memory when storage is full", async () => {
    const notify = vi.fn();
    const storage = {
      getItem: () => "vi",
      setItem: () => {
        throw new DOMException("Full", "QuotaExceededError");
      },
    };
    const service = new LocaleService(document, () => storage, notify);
    service.initialize();
    await service.select("ja");
    expect(useLocaleStore().languageId).toBe("ja");
    expect(document.documentElement.lang).toBe("ja");
    expect(notify).toHaveBeenCalledOnce();
    expect(notify).toHaveBeenCalledWith(t("messages.languageSaveFailed"));
  });
});

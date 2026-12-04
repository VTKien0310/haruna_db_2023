import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import AuthProfilePage from "@/modules/auth/pages/AuthProfilePage.vue";
import { ThemeService } from "@/modules/master/services/ThemeService";
import {
  THEME_OPTIONS,
  THEME_STORAGE_KEY,
} from "@/modules/master/ThemeEntities";
import { useThemeStore } from "@/modules/master/stores/ThemeStore";
import {
  useModalService,
  useThemeService,
} from "@/modules/master/MasterServiceContainer";
import { useLocaleService } from "@/modules/localization/LocalizationServiceContainer";
import { appMountOptions } from "../../../support/mountApp";
import { t as masterT } from "@/modules/master/locales";
import { t as localizationT } from "@/modules/localization/locales";
import { t as authT } from "@/modules/auth/locales";
import { useAuthStore } from "@/modules/auth/stores/AuthStore";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";
import { makeProfile } from "../../../factories/Records";
import { LocaleService } from "@/modules/localization/services/LocaleService";
import { LOCALE_STORAGE_KEY } from "@/modules/localization/LocaleEntities";
import { ModalService } from "@/modules/master/services/ModalService";
import type { HNotifications } from "@/libs/ui";

const account = vi.hoisted(() => ({
  refresh: vi.fn(),
  update: vi.fn(),
  signOut: vi.fn(),
  resetUploads: vi.fn(),
}));
const services = vi.hoisted(() => ({
  select: vi.fn(),
  confirm: vi.fn().mockImplementation(async () => true),
}));
vi.mock("@/modules/auth/AuthServiceContainer", () => ({
  useProfileService: () => ({
    refreshCurrentUserProfile: account.refresh,
    updateCurrentUserProfile: account.update,
  }),
  useAuthenticationService: () => ({ signOut: account.signOut }),
}));
vi.mock("@/modules/gallery/GalleryServiceContainer", () => ({
  useUploadMediaService: () => ({ reset: account.resetUploads }),
}));
vi.mock("@/modules/master/MasterServiceContainer", () => ({
  useThemeService: vi.fn(),
  useModalService: vi.fn(),
}));
vi.mock("@/modules/localization/LocalizationServiceContainer", () => ({
  useLocaleService: vi.fn(),
}));

beforeEach(() => {
  account.refresh.mockResolvedValue(undefined);
  const theme = new ThemeService(document, () => localStorage);
  theme.initialize();
  vi.mocked(useThemeService).mockReturnValue(theme);
  services.select = vi.fn(async () => undefined);
  services.confirm = vi.fn(async () => true);
  const locale = new LocaleService(document, () => localStorage);
  locale.initialize();
  useLocaleStore().languageId = "en";
  vi.mocked(useLocaleService).mockReturnValue(locale);
  const modalStub: HNotifications = {
    toast: vi.fn(() => null),
    confirm: services.confirm,
  };
  vi.mocked(useModalService).mockReturnValue(new ModalService(modalStub));
});
afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("lang");
  document.documentElement.style.removeProperty("color-scheme");
});

describe("AuthProfilePage appearance", () => {
  it("stretches the logout button across the profile container", async () => {
    const wrapper = mount(AuthProfilePage, appMountOptions());
    await flushPromises();
    try {
      expect(wrapper.get('button[aria-label="logout"]').classes()).toContain(
        "w-full!",
      );
    } finally {
      wrapper.unmount();
    }
  });

  it.each(THEME_OPTIONS)(
    "selects $label without submitting the account form",
    async (theme) => {
      const wrapper = mount(AuthProfilePage, appMountOptions());
      await flushPromises();
      const control = wrapper.get('[role="combobox"]');
      expect(control.attributes("aria-label")).toBe(
        localizationT("elements.themeLabel"),
      );
      expect(control.attributes("aria-describedby")).toBe(
        "theme-device-description",
      );
      expect(control.element.closest("form")).toBeNull();
      expect(wrapper.text()).toContain(
        localizationT("elements.themeDeviceDescription"),
      );
      await control.trigger("keydown", { key: "Enter" });
      const options = document.querySelectorAll('[role="option"]');
      expect(options.length).toBeGreaterThanOrEqual(THEME_OPTIONS.length);
      const option = Array.from(options).find(
        (node) => node.textContent?.trim() === theme.label,
      )!;
      option.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      option.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await flushPromises();
      expect(useThemeStore().themeId).toBe(theme.id);
      expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe(theme.id);
      expect(document.documentElement.dataset.theme).toBe(theme.id);
      expect(account.update).not.toHaveBeenCalled();
      expect(account.signOut).not.toHaveBeenCalled();
      expect((control.element as HTMLInputElement).value).toBe(theme.label);
    },
  );
});

describe("AuthProfilePage dates", () => {
  it("shows date pickers with seniority info and enables saving on date change", async () => {
    useAuthStore().profile = makeProfile();
    const wrapper = mount(AuthProfilePage, appMountOptions());
    await flushPromises();
    try {
      const birthDate = wrapper.get('input[name="birth_date"]');
      const workStartDate = wrapper.get('input[name="work_start_date"]');
      expect(birthDate.attributes("type")).toBe("date");
      expect(workStartDate.attributes("type")).toBe("date");
      expect((birthDate.element as HTMLInputElement).value).toBe("1990-01-01");
      expect((workStartDate.element as HTMLInputElement).value).toBe(
        "2020-04-01",
      );
      expect(wrapper.text()).toContain(authT("elements.workStartDateInfo"));

      const save = wrapper.get('button[type="submit"]');
      expect(save.attributes("disabled")).toBeDefined();
      await workStartDate.setValue("2021-06-07");
      expect(save.attributes("disabled")).toBeUndefined();
    } finally {
      wrapper.unmount();
    }
  });
});

describe("AuthProfilePage language", () => {
  function findApplyButton(wrapper: ReturnType<typeof mount>) {
    return wrapper
      .findAll("button")
      .find((button) =>
        button.text().includes(localizationT("elements.languageApplyButton")),
      )!;
  }

  function lastCombobox(wrapper: ReturnType<typeof mount>) {
    return wrapper.findAll('[role="combobox"]').at(-1)!;
  }

  it("render the language picker outside the profile form", async () => {
    const wrapper = mount(AuthProfilePage, appMountOptions());
    await flushPromises();
    try {
      const labels = wrapper.findAll('[role="combobox"]');
      expect(labels.length).toBeGreaterThanOrEqual(2);
      const language = lastCombobox(wrapper);
      expect(language.attributes("aria-label")).toBe(
        localizationT("elements.languageLabel"),
      );
      expect(language.attributes("aria-describedby")).toBe(
        "language-device-description",
      );
      expect(language.element.closest("form")).toBeNull();
      expect(wrapper.text()).toContain(
        localizationT("elements.languageDeviceDescription"),
      );
      expect((language.element as HTMLInputElement).value).toBe("English");
      expect(findApplyButton(wrapper).attributes("disabled")).toBeDefined();
      expect(account.update).not.toHaveBeenCalled();
      expect(account.signOut).not.toHaveBeenCalled();
    } finally {
      wrapper.unmount();
    }
  });

  it("applies the chosen language after confirmation and re-renders the picker", async () => {
    const wrapper = mount(AuthProfilePage, appMountOptions());
    await flushPromises();
    try {
      const languageControl = lastCombobox(wrapper);
      await languageControl.trigger("keydown", { key: "Enter" });
      const localeOptions = Array.from(
        document.querySelectorAll('[role="option"]'),
      ).filter((node) =>
        ["English", "Tiếng Việt", "日本語"].includes(
          node.textContent?.trim() ?? "",
        ),
      );
      const japanese = localeOptions.find(
        (node) => node.textContent?.trim() === "日本語",
      )!;
      japanese.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      japanese.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await flushPromises();

      const apply = findApplyButton(wrapper);
      expect(apply.attributes("disabled")).toBeUndefined();
      await apply.trigger("click");
      await flushPromises();

      const expectedMessage =
        "The app will be displayed in 日本語. You can change it again later.";
      expect(services.confirm).toHaveBeenCalledTimes(1);
      const firstCall = services.confirm.mock
        .calls[0]?.[0] as unknown as Record<string, unknown>;
      expect(firstCall.title).toBe("Change language?");
      expect(firstCall.message).toBe(expectedMessage);
      expect(firstCall.okText).toBe("Apply");
      expect(firstCall.cancelText).toBe("Cancel");
      expect(useLocaleStore().languageId).toBe("ja");
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe("ja");
      expect(document.documentElement.lang).toBe("ja");
      const refreshed = lastCombobox(wrapper);
      expect((refreshed.element as HTMLInputElement).value).toBe("日本語");
      expect(findApplyButton(wrapper).attributes("disabled")).toBeDefined();
      expect(account.update).not.toHaveBeenCalled();
      expect(account.signOut).not.toHaveBeenCalled();
    } finally {
      wrapper.unmount();
    }
  });

  it("reverts the picker when confirmation is declined", async () => {
    services.confirm.mockResolvedValueOnce(false);
    const localeServiceMock = vi.mocked(useLocaleService);
    const selectSpy = vi.fn(async () => undefined);
    localeServiceMock.mockReturnValueOnce({
      initialize: () => undefined,
      select: selectSpy,
    } as unknown as ReturnType<typeof useLocaleService>);
    const wrapper = mount(AuthProfilePage, appMountOptions());
    await flushPromises();
    try {
      const languageControl = lastCombobox(wrapper);
      await languageControl.trigger("keydown", { key: "Enter" });
      const viet = Array.from(
        document.querySelectorAll('[role="option"]'),
      ).find((node) => node.textContent?.trim() === "Tiếng Việt")!;
      viet.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
      viet.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await flushPromises();

      const apply = findApplyButton(wrapper);
      await apply.trigger("click");
      await flushPromises();

      expect(selectSpy).not.toHaveBeenCalled();
      expect(useLocaleStore().languageId).toBe("en");
      expect((lastCombobox(wrapper).element as HTMLInputElement).value).toBe(
        "English",
      );
      expect(findApplyButton(wrapper).attributes("disabled")).toBeDefined();
    } finally {
      wrapper.unmount();
    }
  });
});

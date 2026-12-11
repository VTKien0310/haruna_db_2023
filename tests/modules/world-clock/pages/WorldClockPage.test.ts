import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { HSelect } from "@/libs/ui";
import { useAuthStore } from "@/modules/auth/stores/AuthStore";
import WorldClock from "@/modules/world-clock/components/WorldClock.vue";
import { t } from "@/modules/world-clock/locales";
import WorldClockPage from "@/modules/world-clock/pages/WorldClockPage.vue";
import { makeProfile } from "../../../factories/Records";
import { appMountOptions } from "../../../support/mountApp";

const profileService = vi.hoisted(() => ({
  refreshCurrentUserProfile: vi.fn<() => Promise<void>>(),
  updateWorldClockTimezones: vi.fn<(timezones: string[]) => Promise<boolean>>(),
}));
const lifecycle = vi.hoisted(() => ({
  leave: undefined as (() => void) | undefined,
}));

vi.mock("@/modules/auth/AuthServiceContainer", () => ({
  useProfileService: () => profileService,
}));
vi.mock("@ionic/vue", async () => {
  const { defineComponent, h, onMounted } = await import("vue");
  return {
    IonPage: defineComponent({
      setup:
        (_, { slots }) =>
        () =>
          h("div", slots.default?.()),
    }),
    onIonViewDidEnter: onMounted,
    onIonViewWillLeave: (callback: () => void) => {
      lifecycle.leave = callback;
    },
  };
});

describe("WorldClockPage", () => {
  let wrapper: VueWrapper | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-11-17T20:00:00Z"));
    lifecycle.leave = undefined;
    profileService.refreshCurrentUserProfile
      .mockReset()
      .mockResolvedValue(undefined);
    profileService.updateWorldClockTimezones
      .mockReset()
      .mockImplementation(async (timezones) => {
        const authStore = useAuthStore();
        if (authStore.profile) {
          authStore.profile = {
            ...authStore.profile,
            world_clock_timezones: timezones,
          };
        }
        return true;
      });
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const mountPage = (timezones?: string[]): VueWrapper => {
    const authStore = useAuthStore();
    authStore.profile = timezones
      ? makeProfile({ world_clock_timezones: timezones })
      : null;
    wrapper = mount(WorldClockPage, appMountOptions());
    return wrapper;
  };

  const selectTimezone = async (
    page: VueWrapper,
    timezone: string,
  ): Promise<void> => {
    const picker = page.get(`input[aria-label="${t("elements.addTimezone")}"]`);
    await picker.trigger("click");
    await picker.setValue(timezone);
    await flushPromises();

    const option = Array.from(
      document.body.querySelectorAll<HTMLElement>('[role="option"]'),
    ).find((candidate) => candidate.textContent?.startsWith(timezone));
    expect(option).toBeDefined();
    option?.click();
    await flushPromises();
  };

  const deferProfileLoad = (timezones: string[]): (() => void) => {
    let finishProfileLoad: () => void = () => undefined;
    profileService.refreshCurrentUserProfile.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishProfileLoad = () => {
            useAuthStore().profile = makeProfile({
              world_clock_timezones: timezones,
            });
            resolve();
          };
        }),
    );

    return () => finishProfileLoad();
  };

  it("loads the missing profile and shows an empty world clock", async () => {
    profileService.refreshCurrentUserProfile.mockImplementation(async () => {
      useAuthStore().profile = makeProfile({ world_clock_timezones: [] });
    });
    const page = mountPage();
    await flushPromises();

    expect(profileService.refreshCurrentUserProfile).toHaveBeenCalledOnce();
    expect(page.text()).toContain(t("messages.emptyWorldClock"));
    expect(
      (
        page.get(`input[aria-label="${t("elements.addTimezone")}"]`)
          .element as HTMLInputElement
      ).disabled,
    ).toBe(false);
  });

  it("blocks world-clock edits when loading the profile fails", async () => {
    const page = mountPage();
    await flushPromises();

    expect(
      (
        page.get(`input[aria-label="${t("elements.addTimezone")}"]`)
          .element as HTMLInputElement
      ).disabled,
    ).toBe(true);
    expect(page.text()).not.toContain(t("messages.emptyWorldClock"));

    page
      .getComponent(WorldClock)
      .getComponent(HSelect)
      .vm.$emit("update:modelValue", "Europe/London");
    await flushPromises();

    expect(profileService.updateWorldClockTimezones).not.toHaveBeenCalled();
  });

  it("disables world-clock controls while loading the profile", async () => {
    const finishProfileLoad = deferProfileLoad(["Asia/Tokyo"]);
    const page = mountPage();
    await flushPromises();

    expect(page.text()).toContain(t("messages.loadingWorldClock"));
    expect(
      (
        page.get(`input[aria-label="${t("elements.addTimezone")}"]`)
          .element as HTMLInputElement
      ).disabled,
    ).toBe(true);

    finishProfileLoad();
    await flushPromises();

    expect(page.text()).not.toContain(t("messages.loadingWorldClock"));
    expect(page.text()).toContain("Asia/Tokyo");
  });

  it("renders saved timezone cards", async () => {
    const page = mountPage(["Asia/Tokyo", "Europe/London"]);
    await flushPromises();

    expect(page.text()).toContain("Asia/Tokyo");
    expect(page.text()).toContain("Europe/London");
    expect(page.text()).toContain("UTC+09:00");
    expect(page.findAll("time")).toHaveLength(2);
  });

  it("adds a timezone and saves the ordered list", async () => {
    const page = mountPage(["Asia/Tokyo"]);
    await selectTimezone(page, "Europe/London");

    expect(profileService.updateWorldClockTimezones).toHaveBeenCalledWith([
      "Asia/Tokyo",
      "Europe/London",
    ]);
    expect(page.text()).toContain("Europe/London");
  });

  it("preserves saved aliases omitted from the picker when editing", async () => {
    const pickerTimezones = Intl.supportedValuesOf("timeZone").filter(
      (timezone) => timezone !== "Europe/Kyiv",
    );
    vi.spyOn(Intl, "supportedValuesOf").mockReturnValue(pickerTimezones);
    const page = mountPage(["Europe/Kyiv", "Asia/Tokyo"]);

    expect(page.text()).toContain("Europe/Kyiv");
    expect(page.findAll("time")).toHaveLength(2);

    await selectTimezone(page, "Europe/London");

    expect(profileService.updateWorldClockTimezones).toHaveBeenCalledWith([
      "Europe/Kyiv",
      "Asia/Tokyo",
      "Europe/London",
    ]);
    expect(page.text()).toContain("Europe/Kyiv");
  });

  it("normalizes saved Vietnam aliases to the preferred id", async () => {
    const page = mountPage(["Asia/Saigon"]);
    await flushPromises();

    expect(page.text()).toContain("Asia/Ho_Chi_Minh");
    expect(page.text()).not.toContain("Asia/Saigon");
    expect(page.findAll("time")).toHaveLength(1);

    const picker = page.get(`input[aria-label="${t("elements.addTimezone")}"]`);
    await picker.trigger("click");
    await picker.setValue("Asia/Ho_Chi_Minh");
    await flushPromises();

    expect(document.body.querySelectorAll('[role="option"]')).toHaveLength(0);

    await selectTimezone(page, "Europe/London");

    expect(profileService.updateWorldClockTimezones).toHaveBeenCalledWith([
      "Asia/Ho_Chi_Minh",
      "Europe/London",
    ]);
  });

  it("removes a timezone and saves the remaining list", async () => {
    const page = mountPage(["Asia/Tokyo", "Europe/London"]);
    await page
      .get('button[aria-label="Remove timezone Asia/Tokyo"]')
      .trigger("click");
    await flushPromises();

    expect(profileService.updateWorldClockTimezones).toHaveBeenCalledWith([
      "Europe/London",
    ]);
    expect(page.text()).not.toContain("Asia/Tokyo");
    expect(page.text()).toContain("Europe/London");
  });

  it("hides invalid zones and drops them on the next save", async () => {
    const page = mountPage(["Asia/Tokyo", "Unknown/Zone", "Asia/Tokyo"]);
    expect(page.text()).not.toContain("Unknown/Zone");
    expect(page.findAll("time")).toHaveLength(1);

    await page
      .get('button[aria-label="Remove timezone Asia/Tokyo"]')
      .trigger("click");
    await flushPromises();

    expect(profileService.updateWorldClockTimezones).toHaveBeenCalledWith([]);
  });

  it("disables adding a timezone at the six-zone limit", async () => {
    const page = mountPage([
      "Asia/Tokyo",
      "Europe/London",
      "America/New_York",
      "UTC",
      "Australia/Sydney",
      "Pacific/Auckland",
    ]);
    const addPicker = page.get(
      `input[aria-label="${t("elements.addTimezone")}"]`,
    ).element as HTMLInputElement;

    expect(addPicker.disabled).toBe(true);
    expect(page.text()).toContain(t("messages.worldClockLimit"));
  });

  it("keeps the previous timezone list when saving fails", async () => {
    const page = mountPage(["Asia/Tokyo"]);
    profileService.updateWorldClockTimezones.mockResolvedValue(false);
    await selectTimezone(page, "Europe/London");

    expect(profileService.updateWorldClockTimezones).toHaveBeenCalledWith([
      "Asia/Tokyo",
      "Europe/London",
    ]);
    expect(page.text()).toContain("Asia/Tokyo");
    expect(page.text()).not.toContain("Europe/London");
  });

  it("stops the clock timer when the page leaves", async () => {
    const page = mountPage(["Asia/Tokyo"]);
    await flushPromises();
    const initialTime = page.get("time").text();

    await vi.advanceTimersByTimeAsync(1000);
    const updatedTime = page.get("time").text();
    expect(updatedTime).not.toBe(initialTime);

    lifecycle.leave?.();
    await vi.advanceTimersByTimeAsync(2000);
    expect(page.get("time").text()).toBe(updatedTime);
  });

  it("does not start the clock if the page leaves during profile loading", async () => {
    const finishProfileLoad = deferProfileLoad(["Asia/Tokyo"]);
    const page = mountPage();
    await flushPromises();

    lifecycle.leave?.();
    finishProfileLoad();
    await flushPromises();
    const displayedTime = page.get("time").text();

    await vi.advanceTimersByTimeAsync(2000);

    expect(page.get("time").text()).toBe(displayedTime);
  });
});

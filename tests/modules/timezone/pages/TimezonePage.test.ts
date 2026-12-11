import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { t } from "@/modules/timezone/locales";
import TimezonePage from "@/modules/timezone/pages/TimezonePage.vue";
import { TimezoneConversionService } from "@/modules/timezone/services/TimezoneConversionService";
import { appMountOptions } from "../../../support/mountApp";

const toast = vi.hoisted(() => ({ info: vi.fn(), error: vi.fn() }));

vi.mock("@/modules/master/MasterServiceContainer", () => ({
  useToastService: () => toast,
}));
vi.mock("@ionic/vue", async () => {
  const { defineComponent, h } = await import("vue");
  return {
    IonPage: defineComponent({
      setup:
        (_, { slots }) =>
        () =>
          h("div", slots.default?.()),
    }),
  };
});

const originalClipboardDescriptor = Object.getOwnPropertyDescriptor(
  navigator,
  "clipboard",
);

describe("TimezonePage", () => {
  let wrapper: VueWrapper | undefined;
  let writeText: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.spyOn(
      TimezoneConversionService.prototype,
      "detectLocalTimezone",
    ).mockReturnValue("Asia/Tokyo");
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2025-11-17T20:00:00Z"));
    writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    toast.info.mockReset();
    toast.error.mockReset();
  });

  afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
    vi.restoreAllMocks();
    if (originalClipboardDescriptor) {
      Object.defineProperty(
        navigator,
        "clipboard",
        originalClipboardDescriptor,
      );
    } else {
      Reflect.deleteProperty(navigator, "clipboard");
    }
  });

  const mountPage = (): VueWrapper => {
    wrapper = mount(TimezonePage, appMountOptions());
    return wrapper;
  };

  it("defaults both timezone pickers to the browser timezone", () => {
    const page = mountPage();
    const timezonePickers = page.findAll('input[role="combobox"]');

    expect((timezonePickers[0].element as HTMLInputElement).value).toContain(
      "Asia/Tokyo",
    );
    expect((timezonePickers[1].element as HTMLInputElement).value).toContain(
      "Asia/Tokyo",
    );
  });

  it("converts typed time using the selected timezones", async () => {
    const page = mountPage();
    await page
      .get(`input[aria-label="${t("elements.timeInput")}"]`)
      .setValue("15:30");
    await flushPromises();

    expect(page.get("output").text()).toBe(
      new Intl.DateTimeFormat("en", {
        dateStyle: "full",
        timeStyle: "long",
        timeZone: "Asia/Tokyo",
      }).format(new Date("2025-11-18T06:30:00Z")),
    );
  });

  it("locks the source picker and shows the detected timezone", async () => {
    const page = mountPage();
    await page
      .get(`input[aria-label="${t("elements.timeInput")}"]`)
      .setValue("3pm PST");
    await flushPromises();

    const sourcePicker = page.get(
      `input[aria-label="${t("elements.sourceTimezone")}"]`,
    ).element as HTMLInputElement;
    expect(sourcePicker.disabled).toBe(true);
    expect(page.text()).toContain("Detected: PST (UTC-08:00)");
  });

  it("copies the live result and shows an info toast", async () => {
    const page = mountPage();
    await page
      .get(`input[aria-label="${t("elements.timeInput")}"]`)
      .setValue("15:30");
    await flushPromises();
    const result = page.get("output").text();
    await page
      .get(`button[aria-label="${t("elements.copyResult")}"]`)
      .trigger("click");
    await flushPromises();

    expect(writeText).toHaveBeenCalledWith(result);
    expect(toast.info).toHaveBeenCalledWith(t("messages.copied"));
  });

  it.each(["not a date or time", "2025-11-17 15:99"])(
    "shows an inline error for non-empty unparseable input: %s",
    async (input) => {
      const page = mountPage();
      await page
        .get(`input[aria-label="${t("elements.timeInput")}"]`)
        .setValue(input);
      await flushPromises();

      expect(page.text()).toContain(t("messages.couldNotParse"));
      expect(page.find("output").exists()).toBe(false);
      expect(
        page
          .get(`button[aria-label="${t("elements.copyResult")}"]`)
          .attributes("disabled"),
      ).toBeDefined();
    },
  );
});

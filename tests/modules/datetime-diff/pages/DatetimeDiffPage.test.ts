import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { t } from "@/modules/datetime-diff/locales";
import DatetimeDiffPage from "@/modules/datetime-diff/pages/DatetimeDiffPage.vue";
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

describe("DatetimeDiffPage", () => {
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
    wrapper = mount(DatetimeDiffPage, appMountOptions());
    return wrapper;
  };

  const selectTimezone = async (
    page: VueWrapper,
    label: string,
    search: string,
    optionText: string,
  ): Promise<void> => {
    const input = page.get(`input[aria-label="${label}"]`);
    await input.trigger("click");
    await input.setValue(search);
    await flushPromises();
    const option = [
      ...document.querySelectorAll<HTMLElement>('[role="option"]'),
    ].find((candidate) => candidate.textContent?.trim() === optionText);
    if (!option) {
      throw new Error(`Timezone option not found: ${optionText}`);
    }
    option.click();
    await flushPromises();
  };

  it("defaults both timezone pickers and leaves the empty result hidden", () => {
    const page = mountPage();
    const timezonePickers = page.findAll('input[role="combobox"]');

    expect(timezonePickers).toHaveLength(2);
    expect((timezonePickers[0].element as HTMLInputElement).value).toContain(
      "Asia/Tokyo",
    );
    expect((timezonePickers[1].element as HTMLInputElement).value).toContain(
      "Asia/Tokyo",
    );
    expect(page.find('[aria-live="polite"]').exists()).toBe(false);
    expect(
      page
        .get(`button[aria-label="${t("elements.copyResult")}"]`)
        .attributes("disabled"),
    ).toBeDefined();
  });

  it("updates both results live in date and date-time modes", async () => {
    const page = mountPage();
    await page
      .get(`input[aria-label="${t("elements.startDate")}"]`)
      .setValue("2025-01-01");
    await page
      .get(`input[aria-label="${t("elements.endDate")}"]`)
      .setValue("2025-03-15");
    await flushPromises();

    expect(
      page.get(`[aria-label="${t("elements.timezoneAwareResult")}"]`).text(),
    ).toContain("Months: 2");
    expect(
      page.get(`[aria-label="${t("elements.wallClockResult")}"]`).text(),
    ).toContain("Days: 73");

    await page
      .get(`button[aria-label="${t("elements.datetime")}"]`)
      .trigger("click");
    await flushPromises();
    const startDateTime = page.get(
      `input[aria-label="${t("elements.startDateTime")}"]`,
    ).element as HTMLInputElement;
    expect(startDateTime.type).toBe("datetime-local");
    expect(startDateTime.step).toBe("1");
    expect(startDateTime.value).toBe("2025-01-01T00:00");

    await page
      .get(`input[aria-label="${t("elements.startDateTime")}"]`)
      .setValue("2025-01-01T09:00:00");
    await page
      .get(`input[aria-label="${t("elements.endDateTime")}"]`)
      .setValue("2025-01-01T10:30:00");
    await flushPromises();
    expect(
      page.get(`[aria-label="${t("elements.timezoneAwareResult")}"]`).text(),
    ).toContain("Minutes: 30");
    expect(
      page.get(`[aria-label="${t("elements.wallClockResult")}"]`).text(),
    ).toContain("Minutes: 30");
  });

  it("shows different timezone-aware and wall-clock results", async () => {
    const page = mountPage();
    await page
      .get(`button[aria-label="${t("elements.datetime")}"]`)
      .trigger("click");
    await page
      .get(`input[aria-label="${t("elements.startDateTime")}"]`)
      .setValue("2025-01-01T09:00:00");
    await page
      .get(`input[aria-label="${t("elements.endDateTime")}"]`)
      .setValue("2025-01-01T00:00:00");
    await selectTimezone(
      page,
      t("elements.endTimezone"),
      "UTC (UTC+00:00)",
      "UTC (UTC+00:00)",
    );
    await flushPromises();

    expect(
      page.get(`[aria-label="${t("elements.timezoneAwareResult")}"]`).text(),
    ).toContain(t("elements.directionSame"));
    expect(
      page.get(`[aria-label="${t("elements.wallClockResult")}"]`).text(),
    ).toContain(t("elements.directionBefore"));
    expect(
      page.get(`[aria-label="${t("elements.wallClockResult")}"]`).text(),
    ).toContain("Hours: 9");
  });

  it("shows a DST-gap error while keeping the wall-clock result available", async () => {
    const page = mountPage();
    await page
      .get(`button[aria-label="${t("elements.datetime")}"]`)
      .trigger("click");
    await page
      .get(`input[aria-label="${t("elements.startDateTime")}"]`)
      .setValue("2025-03-09T02:30:00");
    await page
      .get(`input[aria-label="${t("elements.endDateTime")}"]`)
      .setValue("2025-03-09T03:30:00");
    await selectTimezone(
      page,
      t("elements.startTimezone"),
      "America/New_York",
      "America/New_York (UTC-05:00)",
    );
    await flushPromises();

    expect(page.get('[role="alert"]').text()).toContain(t("elements.start"));
    expect(
      page.find(`[aria-label="${t("elements.timezoneAwareResult")}"]`).exists(),
    ).toBe(false);
    expect(
      page.get(`[aria-label="${t("elements.wallClockResult")}"]`).text(),
    ).toContain("Hours: 1");
  });

  it("copies both results and shows an info toast", async () => {
    const page = mountPage();
    await page
      .get(`input[aria-label="${t("elements.startDate")}"]`)
      .setValue("2025-01-01");
    await page
      .get(`input[aria-label="${t("elements.endDate")}"]`)
      .setValue("2025-01-02");
    await flushPromises();
    await page
      .get(`button[aria-label="${t("elements.copyResult")}"]`)
      .trigger("click");
    await flushPromises();

    expect(writeText).toHaveBeenCalledOnce();
    expect(writeText.mock.calls[0][0]).toContain(
      t("elements.timezoneAwareResult"),
    );
    expect(writeText.mock.calls[0][0]).toContain(t("elements.wallClockResult"));
    expect(toast.info).toHaveBeenCalledWith(t("messages.copied"));
  });

  it("shows an error toast when copying fails", async () => {
    writeText.mockRejectedValue(new Error("clipboard unavailable"));
    const page = mountPage();
    await page
      .get(`input[aria-label="${t("elements.startDate")}"]`)
      .setValue("2025-01-01");
    await page
      .get(`input[aria-label="${t("elements.endDate")}"]`)
      .setValue("2025-01-02");
    await flushPromises();
    await page
      .get(`button[aria-label="${t("elements.copyResult")}"]`)
      .trigger("click");
    await flushPromises();

    expect(toast.error).toHaveBeenCalledWith(t("messages.copyFailed"));
  });
});

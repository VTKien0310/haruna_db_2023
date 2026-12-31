import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import AttendanceForecastPage from "@/modules/attendance/pages/AttendanceForecastPage.vue";
import { AttendanceForecastService } from "@/modules/attendance/services/AttendanceForecastService";
import { AttendanceFormService } from "@/modules/attendance/services/AttendanceFormService";
import { AttendancePresentationService } from "@/modules/attendance/services/AttendancePresentationService";
import { useAttendanceStore } from "@/modules/attendance/AttendanceStore";
import {
  BackendApiError,
  BackendApiResult,
} from "@/ports/backend/BackendPortTypes";
import { appMountOptions } from "../../support/mountApp";
import { makeBackendFake } from "../../fakes/BackendFake";
import { savingsForecast, usageForecast } from "./AttendanceFixtures";
import { t } from "@/modules/attendance/locales";

const dependencies = vi.hoisted(() => ({
  service: null as AttendanceForecastService | null,
}));

vi.mock("@/modules/attendance/AttendanceServiceContainer", async () => {
  const { AttendancePresentationService } =
    await import("@/modules/attendance/services/AttendancePresentationService");
  const { AttendanceFormService } =
    await import("@/modules/attendance/services/AttendanceFormService");
  return {
    useAttendanceForecastService: () => dependencies.service,
    useAttendancePresentationService: () => new AttendancePresentationService(),
    useAttendanceFormService: () =>
      new AttendanceFormService(new AttendancePresentationService()),
  };
});

vi.mock("@ionic/vue", async () => {
  const vue = await import("vue");
  return {
    IonPage: vue.defineComponent({
      setup:
        (_, { slots }) =>
        () =>
          vue.h("div", slots.default?.()),
    }),
    onIonViewDidEnter: (callback: () => void) => vue.onMounted(callback),
  };
});

describe("AttendanceForecastPage", () => {
  let backend: ReturnType<typeof makeBackendFake>;

  beforeEach(() => {
    backend = makeBackendFake();
    const display = new AttendancePresentationService();
    dependencies.service = new AttendanceForecastService(
      backend.port,
      new AttendanceFormService(display),
    );
    useAttendanceStore().state.owner = "owner";
  });

  it("loads and shows the current-pace summary", async () => {
    backend.get.mockResolvedValue(BackendApiResult.ok(usageForecast()));
    const wrapper = mount(AttendanceForecastPage, appMountOptions());
    await flushPromises();

    expect(backend.get).toHaveBeenCalledWith("pto/banks/current/forecast");
    expect(wrapper.text()).toContain(t("forecastYearEndBalance"));
    expect(wrapper.text()).toContain("7d 1h 16m");
    expect(wrapper.text()).toContain(t("forecastBookedLeaveDeducted"));
    expect(wrapper.text()).toContain("220");

    useAttendanceStore().state.owner = "next-owner";
    await flushPromises();
    expect(backend.get).toHaveBeenCalledTimes(2);
  });

  it("shows a negative projection rate and an already-negative balance", async () => {
    backend.get.mockResolvedValue(
      BackendApiResult.ok(
        usageForecast({
          remaining_balance: -60,
          projected_year_end_balance: -120,
          recommended_usage: {
            per_workday: 14.79,
            per_week: 73.95,
            per_month: 321.15,
          },
        }),
      ),
    );
    const wrapper = mount(AttendanceForecastPage, appMountOptions());
    await flushPromises();

    expect(wrapper.text()).toContain(t("forecastRecommendedUsage"));
    expect(wrapper.text()).toContain("14.7m");
    expect(wrapper.text()).toContain(t("forecastNegativeBalance"));
  });

  it("sends half-day targets and leads with the per-workday rate", async () => {
    backend.get.mockResolvedValue(BackendApiResult.ok(usageForecast()));
    backend.post.mockResolvedValue(BackendApiResult.ok(savingsForecast()));
    const wrapper = mount(AttendanceForecastPage, appMountOptions());
    await flushPromises();
    await wrapper.get('input[type="number"]').setValue("3.5");
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(backend.post).toHaveBeenCalledWith(
      "pto/banks/current/savings-forecast",
      { target_balance: 1680 },
    );
    expect(wrapper.text()).toContain("3d 4h 0m");
    expect(wrapper.text()).toContain(t("forecastMaximumPerWorkday"));
    expect(wrapper.text()).toContain("9.5m");
    expect(wrapper.text()).toContain(t("forecastPaceMeetsTarget"));
  });

  it.each([
    ["", "ptoTargetRequired"],
    ["-0.5", "ptoTargetInvalid"],
    ["0.25", "ptoTargetInvalid"],
    ["8", "ptoTargetAboveBalance"],
  ] as const)(
    "blocks invalid target %s before the API call",
    async (value, errorKey) => {
      backend.get.mockResolvedValue(BackendApiResult.ok(usageForecast()));
      const wrapper = mount(AttendanceForecastPage, appMountOptions());
      await flushPromises();
      await wrapper.get('input[type="number"]').setValue(value);
      await wrapper.get("form").trigger("submit");

      expect(wrapper.text()).toContain(t(errorKey));
      expect(backend.post).not.toHaveBeenCalled();
    },
  );

  it("disables the target form when the remaining balance is negative", async () => {
    backend.get.mockResolvedValue(
      BackendApiResult.ok(usageForecast({ remaining_balance: -60 })),
    );
    const wrapper = mount(AttendanceForecastPage, appMountOptions());
    await flushPromises();

    expect(
      wrapper.get('input[type="number"]').attributes("disabled"),
    ).toBeDefined();
    expect(wrapper.text()).toContain(t("forecastNegativeBalance"));
    expect(backend.post).not.toHaveBeenCalled();
  });

  it("shows savings failures and lets the user retry", async () => {
    backend.get.mockResolvedValue(BackendApiResult.ok(usageForecast()));
    backend.post
      .mockResolvedValueOnce(BackendApiResult.err(new Error("offline")))
      .mockResolvedValueOnce(BackendApiResult.ok(savingsForecast()));
    const wrapper = mount(AttendanceForecastPage, appMountOptions());
    await flushPromises();
    await wrapper.get('input[type="number"]').setValue("3.5");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain(
      t("forecastSavingsFailed"),
    );

    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("retry"))!
      .trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain(t("forecastPaceMeetsTarget"));
  });

  it("keeps the submitted result when the refreshed balance differs", async () => {
    backend.get
      .mockResolvedValueOnce(BackendApiResult.ok(usageForecast()))
      .mockResolvedValueOnce(
        BackendApiResult.ok(usageForecast({ remaining_balance: 960 })),
      );
    backend.post.mockResolvedValue(
      BackendApiResult.ok(
        savingsForecast({
          remaining_balance: 1200,
          target_reachable: 0,
          recommended_usage: { per_workday: 0, per_week: 0, per_month: 0 },
        }),
      ),
    );
    const wrapper = mount(AttendanceForecastPage, appMountOptions());
    await flushPromises();
    await wrapper.get('input[type="number"]').setValue("3.5");
    await wrapper.get("form").trigger("submit");
    await flushPromises();

    expect(wrapper.text()).toContain(t("forecastTargetOutOfReach"));
    expect(wrapper.text()).toContain(t("forecastUpdatedBalance"));
    expect(wrapper.text()).toContain("2d 4h 0m");
    const remainingBalance = wrapper
      .findAll("dt")
      .find((term) => term.text() === t("forecastRemainingBalance"));
    expect(remainingBalance?.element.nextElementSibling?.textContent).toBe(
      "2d 0h 0m",
    );
    await wrapper.get('input[type="number"]').setValue("2.5");
    await wrapper.get("form").trigger("submit");
    expect(wrapper.text()).toContain(t("ptoTargetAboveBalance"));
    expect(backend.post).toHaveBeenCalledTimes(1);
  });

  it.each([
    new Error("offline"),
    new BackendApiError("pto_bank_not_found", "Missing", 404),
  ])(
    "keeps the savings result when its refresh fails with %s",
    async (error) => {
      let finishRefresh!: (
        result: BackendApiResult<ReturnType<typeof usageForecast>, Error>,
      ) => void;
      backend.get
        .mockResolvedValueOnce(BackendApiResult.ok(usageForecast()))
        .mockReturnValueOnce(
          new Promise((resolve) => {
            finishRefresh = resolve;
          }),
        )
        .mockResolvedValueOnce(
          BackendApiResult.ok(usageForecast({ remaining_balance: 960 })),
        );
      backend.post.mockResolvedValue(
        BackendApiResult.ok(
          savingsForecast({ remaining_balance: 1200, target_reachable: 0 }),
        ),
      );
      const wrapper = mount(AttendanceForecastPage, appMountOptions());
      await flushPromises();
      const input = () => wrapper.get<HTMLInputElement>('input[type="number"]');
      await input().setValue("3.5");
      await wrapper.get("form").trigger("submit");
      await flushPromises();

      expect(backend.get).toHaveBeenCalledTimes(2);
      expect(input().element.value).toBe("3.5");
      expect(input().element.disabled).toBe(true);
      expect(wrapper.text()).toContain(t("forecastTargetOutOfReach"));
      expect(wrapper.text()).toContain("2d 4h 0m");

      finishRefresh(BackendApiResult.err(error));
      await flushPromises();
      expect(input().element.value).toBe("3.5");
      expect(input().element.disabled).toBe(true);
      expect(wrapper.text()).toContain(t("loadFailed"));
      expect(wrapper.text()).toContain(t("forecastTargetOutOfReach"));
      expect(wrapper.text()).toContain("2d 4h 0m");

      await wrapper
        .findAll("button")
        .find((button) => button.text() === t("retry"))!
        .trigger("click");
      await flushPromises();
      expect(backend.get).toHaveBeenCalledTimes(3);
      expect(backend.post).toHaveBeenCalledTimes(1);
      expect(input().element.value).toBe("3.5");
      expect(input().element.disabled).toBe(false);
      expect(wrapper.text()).toContain(t("forecastTargetOutOfReach"));
    },
  );

  it("distinguishes no bank from a load failure and retries errors", async () => {
    backend.get
      .mockResolvedValueOnce(
        BackendApiResult.err(
          new BackendApiError("pto_bank_not_found", "Missing", 404),
        ),
      )
      .mockResolvedValueOnce(
        BackendApiResult.err(
          new BackendApiError("profile_not_found", "Missing", 404),
        ),
      )
      .mockResolvedValueOnce(BackendApiResult.ok(usageForecast()));
    const wrapper = mount(AttendanceForecastPage, appMountOptions());
    await flushPromises();
    expect(wrapper.text()).toContain(t("noBank"));

    useAttendanceStore().state.owner = "next-owner";
    await flushPromises();
    expect(wrapper.get('[role="alert"]').text()).toContain(t("loadFailed"));
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("retry"))!
      .trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain(t("forecastYearEndBalance"));
  });
});

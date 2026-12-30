import { AttendanceFormService } from "@/modules/attendance/services/AttendanceFormService";
import { AttendancePresentationService } from "@/modules/attendance/services/AttendancePresentationService";
import { describe, it, expect, vi } from "vitest";
import { mount, flushPromises } from "@vue/test-utils";
import { createRouter, createMemoryHistory } from "vue-router";
import AttendanceEntryForm from "@/modules/attendance/components/AttendanceEntryForm.vue";
import AttendanceBankSummary from "@/modules/attendance/components/AttendanceBankSummary.vue";
import AttendanceNavigation from "@/modules/attendance/components/AttendanceNavigation.vue";
import AttendanceDashboard from "@/modules/attendance/components/AttendanceDashboard.vue";
import AttendanceForecastCard from "@/modules/attendance/components/AttendanceForecastCard.vue";
import { useAttendanceStore } from "@/modules/attendance/AttendanceStore";
import { AttendanceForecastService } from "@/modules/attendance/services/AttendanceForecastService";
import { AttendanceService } from "@/modules/attendance/services/AttendanceService";
import { appMountOptions } from "../../support/mountApp";
import { makeBackendFake, queryResult } from "../../fakes/BackendFake";
import { makeModal, makeToast } from "../../fakes/Collaborators";
import { BackendApiResult } from "@/ports/backend/BackendPortTypes";
import { bank, entry, usageForecast } from "./AttendanceFixtures";
import { t } from "@/modules/attendance/locales";
const display = new AttendancePresentationService();
const forms = new AttendanceFormService(display);
const dependencies = vi.hoisted(() => ({
  service: null as AttendanceService | null,
  forecastService: null as AttendanceForecastService | null,
}));
vi.mock("@/modules/attendance/AttendanceServiceContainer", async () => {
  const { AttendancePresentationService } =
    await import("@/modules/attendance/services/AttendancePresentationService");
  const { AttendanceFormService } =
    await import("@/modules/attendance/services/AttendanceFormService");
  return {
    useAttendancePresentationService: () => new AttendancePresentationService(),
    useAttendanceFormService: () =>
      new AttendanceFormService(new AttendancePresentationService()),
    useAttendanceService: () => dependencies.service,
    useAttendanceForecastService: () => dependencies.forecastService,
  };
});
function configureAttendanceServices(
  backend: ReturnType<typeof makeBackendFake>,
) {
  const service = new AttendanceService(
    backend.port,
    makeToast().service,
    display,
    forms,
    makeModal().service,
  );
  const forecastService = new AttendanceForecastService(backend.port, forms);
  dependencies.service = service;
  dependencies.forecastService = forecastService;
  service.resetSession("owner");
  return { service, forecastService };
}
async function mountDashboard(active: boolean) {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/",
        name: "home",
        component: { template: "<div />" },
      },
      {
        path: "/attendance/pto/forecast",
        name: "attendance.pto-forecast",
        component: { template: "<div />" },
      },
    ],
  });
  await router.push("/");
  const options = appMountOptions();
  options.global.plugins.push(router);
  return mount(AttendanceDashboard, { ...options, props: { active } });
}
describe("AttendanceComponents", () => {
  it("shows missing banks separately from zero and renders original balances", () => {
    const wrapper = mount(AttendanceBankSummary, {
      ...appMountOptions(),
      props: { bank: null },
    });
    expect(wrapper.text()).toContain(t("noBank"));
    const filled = mount(AttendanceBankSummary, {
      ...appMountOptions(),
      props: { bank: bank(), originals: true },
    });
    expect(filled.text()).toContain("1d 3h 30m");
    expect(filled.text()).toContain("—");
  });
  it("submits real form controls through the service and retains input after failure", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
    const backend = makeBackendFake(),
      toast = makeToast();
    dependencies.service = new AttendanceService(
      backend.port,
      toast.service,
      display,
      forms,
      makeModal().service,
    );
    dependencies.service!.resetSession("owner");
    const wrapper = mount(AttendanceEntryForm, appMountOptions());
    await wrapper.get("textarea").setValue("Remember this");
    backend.query(queryResult([]));
    backend.post.mockResolvedValueOnce(
      BackendApiResult.err(new Error("offline")),
    );
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect((wrapper.get("textarea").element as HTMLTextAreaElement).value).toBe(
      "Remember this",
    );
    expect(wrapper.emitted("saved")).toBeUndefined();
    backend.query(queryResult([]));
    backend.post.mockResolvedValueOnce(BackendApiResult.ok({}));
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.emitted("saved")).toHaveLength(1);
    expect((wrapper.get("textarea").element as HTMLTextAreaElement).value).toBe(
      "",
    );
  });
  it("validates clock inputs before writes and exposes exemption accessibly", async () => {
    const backend = makeBackendFake();
    dependencies.service = new AttendanceService(
      backend.port,
      makeToast().service,
      display,
      forms,
      makeModal().service,
    );
    dependencies.service!.resetSession("owner");
    const wrapper = mount(AttendanceEntryForm, appMountOptions());
    await wrapper.get("input[type=time]").setValue("");
    await wrapper.get("form").trigger("submit");
    expect(wrapper.get("[role=alert]").text()).toContain(t("timeInvalid"));
    expect(backend.post).not.toHaveBeenCalled();
    const toggle = wrapper.get("button[aria-pressed]");
    expect(toggle.attributes("aria-pressed")).toBe("false");
    await toggle.trigger("click");
    expect(toggle.attributes("aria-pressed")).toBe("true");
  });
  it("prepopulates editing and saves the child through PATCH", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
    const backend = makeBackendFake();
    dependencies.service = new AttendanceService(
      backend.port,
      makeToast().service,
      display,
      forms,
      makeModal().service,
    );
    dependencies.service!.resetSession("owner");
    const wrapper = mount(AttendanceEntryForm, {
      ...appMountOptions(),
      props: { entry: entry() },
    });
    expect(
      (wrapper.get("input[type=time]").element as HTMLInputElement).value,
    ).toBe("09:00");
    backend.query(queryResult([]));
    backend.patch.mockResolvedValue(BackendApiResult.ok({}));
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(backend.patch).toHaveBeenCalled();
    expect(wrapper.emitted("saved")).toHaveLength(1);
  });
  it("shows unavailable and loading dashboard states with disabled action", async () => {
    configureAttendanceServices(makeBackendFake());
    const store = useAttendanceStore();
    store.state.dashboardStatus = "error";
    const wrapper = await mountDashboard(false);
    expect(wrapper.text()).toContain(t("loadFailed"));
    expect(wrapper.findAll("button")[0].attributes("disabled")).toBeDefined();
    store.state.dashboardStatus = "loading";
    await flushPromises();
    expect(wrapper.text()).toContain(t("loading"));
  });
  it("alerts when not checked in yet, spans the check-in button full-width, and centers PTO cards on mobile", async () => {
    configureAttendanceServices(makeBackendFake());
    const store = useAttendanceStore();
    store.state.dashboardStatus = "ready";
    store.state.today = "2026-11-17";
    store.state.workStart = "2026-01-01";
    store.state.exceptions = [];
    store.state.todayEntries = [];
    store.state.bank = bank();
    const wrapper = await mountDashboard(false);
    const alert = wrapper.get('[role="alert"]');
    expect(alert.text()).toContain(t("required"));
    expect(alert.classes()).toContain("bg-error-container");
    expect(alert.classes()).toContain("text-on-error-container");
    expect(wrapper.find('[role="status"]').exists()).toBe(false);

    const checkInButton = wrapper.get("button");
    expect(checkInButton.text()).toBe(t("checkIn"));
    expect(checkInButton.classes()).toContain("w-full");
    expect(checkInButton.attributes("disabled")).toBeUndefined();

    const bankSummary = wrapper.getComponent(AttendanceBankSummary);
    expect(bankSummary.props("centerOnMobile")).toBe(true);
    expect(bankSummary.get("dl").classes()).toContain("grid-cols-3");
    expect(
      wrapper.findAll(".text-center.md\\:text-left").length,
    ).toBeGreaterThanOrEqual(4);

    store.state.todayEntries = [entry()];
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    const checkedInStatus = wrapper.get('[role="status"]');
    expect(checkedInStatus.text()).toContain("09:00");
    expect(checkedInStatus.classes()).not.toContain("bg-error-container");
  });
  it("shows the year-end projection and opens the forecast page", async () => {
    const backend = makeBackendFake();
    configureAttendanceServices(backend);
    const store = useAttendanceStore();
    store.state.forecastStatus = "ready";
    store.state.forecast = usageForecast();
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: "/home",
          name: "home",
          component: { template: "<div />" },
        },
        {
          path: "/forecast",
          name: "attendance.pto-forecast",
          component: { template: "<div />" },
        },
      ],
    });
    await router.push("/home");
    const options = appMountOptions();
    options.global.plugins.push(router);
    const wrapper = mount(AttendanceForecastCard, options);

    expect(wrapper.text()).toContain("7d 1h 16m");
    expect(wrapper.text()).toContain(t("forecastOnTrack"));
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("openForecast"))!
      .trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("attendance.pto-forecast");
    store.state.forecast = null;
    await flushPromises();
    expect(wrapper.text()).toContain(t("noBank"));
  });
  it("keeps check-in available and retries when the separate forecast fails", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
    const backend = makeBackendFake();
    const { forecastService } = configureAttendanceServices(backend);
    const loadForecast = vi
      .spyOn(forecastService, "loadForecast")
      .mockResolvedValue(true);
    const store = useAttendanceStore();
    store.state.dashboardStatus = "ready";
    store.state.today = "2026-11-17";
    store.state.workStart = "2026-01-01";
    store.state.exceptions = [];
    store.state.todayEntries = [];
    store.state.forecastStatus = "error";
    const wrapper = await mountDashboard(false);

    expect(wrapper.get(`button`).attributes("disabled")).toBeUndefined();
    expect(wrapper.text()).toContain(t("loadFailed"));
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("retry"))!
      .trigger("click");
    expect(loadForecast).toHaveBeenCalledTimes(1);
  });
  it("reloads the forecast after quick check-in finishes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
    const backend = makeBackendFake();
    const { service, forecastService } = configureAttendanceServices(backend);
    const events: string[] = [];
    let finishCheckIn!: () => void;
    const pendingCheckIn = new Promise<void>((resolve) => {
      finishCheckIn = resolve;
    });
    vi.spyOn(service, "quickCheckIn").mockImplementation(async () => {
      events.push("check-in started");
      await pendingCheckIn;
      events.push("check-in finished");
      return true;
    });
    vi.spyOn(forecastService, "loadForecast").mockImplementation(async () => {
      events.push("forecast loaded");
      return true;
    });
    const store = useAttendanceStore();
    store.state.dashboardStatus = "ready";
    store.state.today = "2026-11-17";
    store.state.workStart = "2026-01-01";
    store.state.exceptions = [];
    store.state.todayEntries = [];
    const wrapper = await mountDashboard(false);

    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("checkIn"))!
      .trigger("click");
    await flushPromises();
    expect(events).toEqual(["check-in started"]);

    finishCheckIn();
    await flushPromises();
    expect(events).toEqual([
      "check-in started",
      "check-in finished",
      "forecast loaded",
    ]);
  });
  it("opens navigation for detail routes and supports collapse and links", async () => {
    const router = createRouter({
      history: createMemoryHistory(),
      routes: [
        {
          path: "/detail",
          name: "attendance.detail",
          component: { template: "<div />" },
        },
        {
          path: "/pto",
          name: "attendance.ledger",
          component: { template: "<div />" },
        },
        {
          path: "/forecast",
          name: "attendance.pto-forecast",
          component: { template: "<div />" },
        },
        {
          path: "/create",
          name: "attendance.create",
          component: { template: "<div />" },
        },
        {
          path: "/entries",
          name: "attendance.entries",
          component: { template: "<div />" },
        },
      ],
    });
    await router.push("/detail");
    const options = appMountOptions();
    options.global.plugins.push(router);
    const wrapper = mount(AttendanceNavigation, options);
    expect(wrapper.get("[aria-expanded]").attributes("aria-expanded")).toBe(
      "true",
    );
    expect(wrapper.get("[aria-current=page]").text()).toBe(t("entries"));
    await wrapper.get("[aria-expanded]").trigger("click");
    expect(wrapper.find("#attendance-navigation").exists()).toBe(false);
    await wrapper.get("[aria-expanded]").trigger("click");
    await wrapper
      .findAll("button")
      .find((b) => b.text() === t("ptoForecast"))!
      .trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("attendance.pto-forecast");
    expect(wrapper.emitted("navigate")).toHaveLength(1);
  });
});

describe("AttendanceDashboard lifecycle", () => {
  it("refreshes on entry, foreground, and company midnight, then stops on leave", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T16:59:50Z"));
    const backend = makeBackendFake();
    const { service, forecastService } = configureAttendanceServices(backend);
    const store = useAttendanceStore();
    store.state.today = "2026-11-17";
    const load = vi.spyOn(service, "loadDashboard").mockResolvedValue(true);
    const loadForecast = vi
      .spyOn(forecastService, "loadForecast")
      .mockResolvedValue(true);
    const wrapper = await mountDashboard(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(loadForecast).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      value: "visible",
    });
    document.dispatchEvent(new window.Event("visibilitychange"));
    expect(load).toHaveBeenCalledTimes(2);
    expect(loadForecast).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(load).toHaveBeenCalledTimes(3);
    expect(loadForecast).toHaveBeenCalledTimes(3);
    await wrapper.setProps({ active: false });
    document.dispatchEvent(new window.Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(load).toHaveBeenCalledTimes(3);
    expect(loadForecast).toHaveBeenCalledTimes(3);
    wrapper.unmount();
    expect(vi.getTimerCount()).toBe(0);
    Reflect.deleteProperty(document, "visibilityState");
  });
});

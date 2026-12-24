import { beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createMemoryHistory, createRouter } from "vue-router";
import { nextTick } from "vue";
import AttendanceWorkdayExceptionsPage from "@/modules/attendance/pages/AttendanceWorkdayExceptionsPage.vue";
import AttendanceWorkdayExceptionCreatePage from "@/modules/attendance/pages/AttendanceWorkdayExceptionCreatePage.vue";
import AttendanceWorkdayCalendarPage from "@/modules/attendance/pages/AttendanceWorkdayCalendarPage.vue";
import AttendanceWorkdayCalendar from "@/modules/attendance/components/AttendanceWorkdayCalendar.vue";
import AttendanceNavigation from "@/modules/attendance/components/AttendanceNavigation.vue";
import { AttendanceRouteName } from "@/modules/attendance/AttendanceRouter";
import { AttendanceFormService } from "@/modules/attendance/services/AttendanceFormService";
import { AttendancePresentationService } from "@/modules/attendance/services/AttendancePresentationService";
import { AttendanceService } from "@/modules/attendance/services/AttendanceService";
import { useAttendanceStore } from "@/modules/attendance/AttendanceStore";
import { WorkdayExceptionType } from "@/modules/attendance/AttendanceEntities";
import { useAuthStore } from "@/modules/auth/stores/AuthStore";
import { MasterRouteName } from "@/modules/master/MasterRouter";
import { AuthRouteName } from "@/modules/auth/AuthRouter";
import { BackendApiResult } from "@/ports/backend/BackendPortTypes";
import { t } from "@/modules/attendance/locales";
import { appMountOptions } from "../../support/mountApp";
import {
  makeBackendFake,
  queryError,
  queryResult,
} from "../../fakes/BackendFake";
import { makeModal, makeToast } from "../../fakes/Collaborators";
import { makeUserSpecialPermission } from "../../factories/Records";
import { exception } from "./AttendanceFixtures";

const display = new AttendancePresentationService();
const forms = new AttendanceFormService(display);
const dependencies = vi.hoisted(() => ({
  service: null as AttendanceService | null,
  access: vi.fn(),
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
  };
});
vi.mock("@/modules/attendance/AttendanceGuards", () => ({
  ensureWorkdayExceptionAccess: dependencies.access,
}));
vi.mock("@ionic/vue", async () => {
  const vue = await import("vue");
  return {
    IonPage: vue.defineComponent({
      setup:
        (_, { slots }) =>
        () =>
          vue.h("div", slots.default?.()),
    }),
    onIonViewDidEnter: vue.onMounted,
    onIonViewWillLeave: vue.onBeforeUnmount,
  };
});

async function setup(path = "/workday-exceptions") {
  const backend = makeBackendFake();
  const toast = makeToast();
  const modal = makeModal();
  dependencies.service = new AttendanceService(
    backend.port,
    toast.service,
    display,
    forms,
    modal.service,
  );
  dependencies.service.resetSession("owner");
  const component = { template: "<div />" };
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      {
        path: "/workday-exceptions",
        name: AttendanceRouteName.WORKDAY_EXCEPTIONS,
        component,
      },
      {
        path: "/workday-exceptions/create",
        name: AttendanceRouteName.WORKDAY_EXCEPTION_CREATE,
        component,
      },
      {
        path: "/entries",
        name: AttendanceRouteName.ENTRIES,
        component,
      },
      {
        path: "/attendance/entries/:id",
        name: AttendanceRouteName.DETAIL,
        component,
      },
      {
        path: "/attendance/create",
        name: AttendanceRouteName.CREATE,
        component,
      },
      {
        path: "/workday-calendar",
        name: AttendanceRouteName.WORKDAY_CALENDAR,
        component,
      },
      { path: "/404", name: MasterRouteName.NOT_FOUND, component },
      { path: "/login", name: AuthRouteName.LOGIN, component },
    ],
  });
  await router.push(path);
  const options = appMountOptions();
  options.global.plugins.push(router);
  return { backend, modal, toast, router, options };
}

const past = exception({
  id: "past",
  date: "2026-11-16",
  title: "Past holiday",
});
const future = exception({
  id: "123e4567-e89b-42d3-a456-426614174000",
  date: "2026-11-18",
  title: "Future holiday",
});

function queueCalendarFacts(
  backend: ReturnType<typeof makeBackendFake>,
  count = 1,
) {
  for (let index = 0; index < count * 5; index++)
    backend.query(queryResult([]));
}

function queueCalendarLoad(
  backend: ReturnType<typeof makeBackendFake>,
  exceptions: ReturnType<typeof exception>[] = [],
  missed: string[] = [],
) {
  backend.query(queryResult(exceptions));
  queueCalendarFacts(backend);
  backend.get.mockResolvedValueOnce(BackendApiResult.ok(missed));
}

function calendarParent(kind: string, entryId: string, title: string) {
  return {
    id: `parent-${entryId}`,
    owner_id: "owner",
    entry_id: entryId,
    entry_type: kind,
    title,
    note: "",
    no_deduction: 0,
    created_at: "2026-11-01T00:00:00Z",
    updated_at: "2026-11-01T00:00:00Z",
  };
}

describe("AttendanceWorkdayExceptionsPage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
    dependencies.access.mockResolvedValue(true);
  });

  it("renders all rows and exposes deletion only for mutable dates", async () => {
    const { backend, options } = await setup();
    backend.query(queryResult([past, future]));
    const wrapper = mount(AttendanceWorkdayExceptionsPage, options);
    await flushPromises();
    expect(wrapper.text()).toContain("Past holiday");
    expect(wrapper.text()).toContain("Future holiday");
    expect(wrapper.text()).toContain(t("workdayExceptionImmutable"));
    expect(
      wrapper
        .findAll("button")
        .filter((button) => button.text() === t("workdayExceptionDelete")),
    ).toHaveLength(1);
  });

  it("confirms deletion, calls the API, and reloads the list", async () => {
    const { backend, modal, options } = await setup();
    modal.confirm.mockResolvedValue(true);
    backend.query(queryResult([past, future]));
    const wrapper = mount(AttendanceWorkdayExceptionsPage, options);
    await flushPromises();
    backend.delete.mockResolvedValue(BackendApiResult.ok(null));
    backend.query(queryResult([past]));
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("workdayExceptionDelete"))!
      .trigger("click");
    await flushPromises();
    expect(backend.delete).toHaveBeenCalledWith(
      `attendance/workday-exceptions/${future.id}`,
    );
    expect(wrapper.text()).not.toContain("Future holiday");
    expect(wrapper.text()).toContain("Past holiday");
  });

  it("shows read failures and retries into an empty state", async () => {
    const { backend, options } = await setup();
    backend.query(queryError());
    const wrapper = mount(AttendanceWorkdayExceptionsPage, options);
    await flushPromises();
    expect(wrapper.get("[role=alert]").text()).toContain(
      t("workdayExceptionsLoadFailed"),
    );
    backend.query(queryResult([]));
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("retry"))!
      .trigger("click");
    await flushPromises();
    expect(wrapper.text()).toContain(t("workdayExceptionsEmpty"));
  });

  it("redirects denied access without reading management data", async () => {
    dependencies.access.mockResolvedValue({ name: MasterRouteName.NOT_FOUND });
    const { backend, router, options } = await setup();
    mount(AttendanceWorkdayExceptionsPage, options);
    await flushPromises();
    expect(router.currentRoute.value.name).toBe(MasterRouteName.NOT_FOUND);
    expect(backend.spbClient.from).not.toHaveBeenCalled();
  });

  it("rechecks access and clears rows when the account changes", async () => {
    const { backend, router, options } = await setup();
    backend.query(queryResult([future]));
    const wrapper = mount(AttendanceWorkdayExceptionsPage, options);
    await flushPromises();
    expect(wrapper.text()).toContain("Future holiday");
    dependencies.access.mockResolvedValue({ name: MasterRouteName.NOT_FOUND });
    dependencies.service!.resetSession("next-owner");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe(MasterRouteName.NOT_FOUND);
    expect(useAttendanceStore().state.workdayExceptions).toEqual([]);
    expect(backend.spbClient.from).toHaveBeenCalledTimes(1);
  });
});

describe("AttendanceWorkdayCalendarPage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
  });

  it("loads without management access and renders every same-day exception", async () => {
    const { backend, options } = await setup("/workday-calendar");
    dependencies.access.mockClear();
    queueCalendarLoad(backend, [
      exception({ id: "past", date: "2026-11-16", title: "Past holiday" }),
      exception({
        id: "today-am",
        date: "2026-11-17",
        time: 1,
        title: "Morning holiday",
      }),
      exception({
        id: "today-pm",
        date: "2026-11-17",
        time: 2,
        title: "Afternoon holiday",
      }),
      exception({
        id: "future",
        date: "2026-11-18",
        type: WorkdayExceptionType.WORKDAY,
        title: "Future workday",
      }),
    ]);
    const wrapper = mount(AttendanceWorkdayCalendarPage, options);
    await flushPromises();
    expect(dependencies.access).not.toHaveBeenCalled();
    expect(wrapper.get("h1").text()).toBe(t("workdayCalendar"));
    expect(wrapper.get("h2").text()).toBe("November 2026");
    expect(
      wrapper.get('time[aria-current="date"]').attributes("datetime"),
    ).toBe("2026-11-17");
    const cells = wrapper.findAll("tbody td");
    const pastCell = cells.find((cell) =>
      cell.find('time[datetime="2026-11-16"]').exists(),
    )!;
    const todayCell = cells.find((cell) =>
      cell.find('time[datetime="2026-11-17"]').exists(),
    )!;
    const futureCell = cells.find((cell) =>
      cell.find('time[datetime="2026-11-18"]').exists(),
    )!;
    expect(pastCell.text()).toContain(t("past"));
    expect(todayCell.text()).toContain(t("today"));
    expect(futureCell.text()).toContain(t("future"));
    expect(todayCell.text()).toContain("Morning holiday");
    expect(todayCell.text()).toContain("Afternoon holiday");
    expect(wrapper.text()).toContain("Future workday");
    expect(wrapper.text()).toContain(t("morning"));
    expect(wrapper.text()).toContain(t("afternoon"));
    expect(wrapper.text()).toContain(t("workday"));
    expect(wrapper.text()).not.toContain(t("createWorkdayException"));
    expect(wrapper.text()).not.toContain(t("workdayExceptionDelete"));
  });

  it("keeps empty months visible and clamps navigation to 2026 and the current year", async () => {
    const { backend, options } = await setup("/workday-calendar");
    queueCalendarLoad(backend);
    queueCalendarFacts(backend, 22);
    const wrapper = mount(AttendanceWorkdayCalendarPage, options);
    await flushPromises();
    expect(wrapper.findAll("tbody time")).toHaveLength(30);
    expect(wrapper.text()).toContain(t("workdayCalendarEmpty"));
    const previous = wrapper.get(`button[aria-label="${t("previousMonth")}"]`);
    const next = wrapper.get(`button[aria-label="${t("nextMonth")}"]`);
    for (let index = 0; index < 10; index++) await previous.trigger("click");
    expect(wrapper.get("h2").text()).toBe("January 2026");
    expect(previous.attributes("disabled")).toBeDefined();
    await previous.trigger("click");
    expect(wrapper.get("h2").text()).toBe("January 2026");
    for (let index = 0; index < 11; index++) await next.trigger("click");
    expect(wrapper.get("h2").text()).toBe("December 2026");
    expect(next.attributes("disabled")).toBeDefined();
    await next.trigger("click");
    expect(wrapper.get("h2").text()).toBe("December 2026");
    expect(wrapper.findAll("tbody time")).toHaveLength(31);
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("today"))!
      .trigger("click");
    expect(wrapper.get("h2").text()).toBe("November 2026");
  });

  it("shows read failures and retries into the calendar", async () => {
    const { backend, options } = await setup("/workday-calendar");
    backend.query(queryError());
    queueCalendarFacts(backend);
    backend.get.mockResolvedValueOnce(BackendApiResult.ok([]));
    const wrapper = mount(AttendanceWorkdayCalendarPage, options);
    await flushPromises();
    expect(wrapper.get("[role=alert]").text()).toContain(
      t("workdayExceptionsLoadFailed"),
    );
    queueCalendarLoad(backend);
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("retry"))!
      .trigger("click");
    await flushPromises();
    expect(wrapper.get("h2").text()).toBe("November 2026");
    expect(wrapper.text()).toContain(t("workdayCalendarEmpty"));
  });

  it("shows records and suggestions in work-date order with detail links", async () => {
    const { backend, options } = await setup("/workday-calendar");
    backend.query(queryResult([exception({ date: "2026-11-16" })]));
    const timeOff = { id: "time-off-fact", date: "2026-11-17", type: 1 };
    const missed = { id: "missed-fact", date: "2026-11-17", penalty: 240 };
    backend.query(queryResult([timeOff]));
    backend.query(queryResult([]));
    backend.query(queryResult([]));
    backend.query(queryResult([]));
    backend.query(queryResult([missed]));
    backend.query(
      queryResult([
        calendarParent("time_off_entries", timeOff.id, "Morning leave"),
      ]),
    );
    backend.query(
      queryResult([
        calendarParent("miss_check_in_entries", missed.id, "Recorded absence"),
      ]),
    );
    backend.get.mockResolvedValueOnce(
      BackendApiResult.ok(["2026-11-17", "2026-11-18"]),
    );

    const wrapper = mount(AttendanceWorkdayCalendarPage, options);
    await flushPromises();

    expect(wrapper.text()).toContain("Morning leave");
    expect(wrapper.text()).toContain("Recorded absence");
    expect(wrapper.text()).toContain(t("missedCheckInSuggested"));
    expect(
      wrapper
        .find('a[href="/attendance/entries/parent-time-off-fact"]')
        .exists(),
    ).toBe(true);
    const detailSection = wrapper
      .findAll("section")
      .find((section) => section.text().includes(t("workdayCalendarDetails")))!;
    const dates = detailSection
      .findAll("time")
      .map((time) => time.attributes("datetime"));
    expect(dates).toEqual([
      "2026-11-16",
      "2026-11-17",
      "2026-11-17",
      "2026-11-18",
    ]);
    expect(detailSection.text().match(/2026-11-17/g)).toHaveLength(2);

    queueCalendarFacts(backend);
    await wrapper
      .get(`button[aria-label="${t("previousMonth")}"]`)
      .trigger("click");
    await flushPromises();
    expect(wrapper.get("h2").text()).toBe("October 2026");
    expect(wrapper.text()).not.toContain("Morning leave");
    expect(wrapper.text()).not.toContain("Recorded absence");
  });

  it("keeps holidays visible when attendance data fails and retries those sources", async () => {
    const { backend, options } = await setup("/workday-calendar");
    backend.query(queryResult([exception({ title: "Holiday remains" })]));
    backend.query(queryError());
    for (let index = 0; index < 4; index++) backend.query(queryResult([]));
    backend.get
      .mockResolvedValueOnce(BackendApiResult.ok([]))
      .mockResolvedValueOnce(BackendApiResult.ok(["2026-11-18"]));
    const wrapper = mount(AttendanceWorkdayCalendarPage, options);
    await flushPromises();

    expect(wrapper.get("h2").text()).toBe("November 2026");
    expect(wrapper.text()).toContain("Holiday remains");
    expect(wrapper.get('[role="alert"]').text()).toContain(
      t("workdayCalendarAttendanceLoadFailed"),
    );
    expect(wrapper.text()).not.toContain(t("workdayCalendarEmpty"));

    queueCalendarFacts(backend);
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("retry"))!
      .trigger("click");
    await flushPromises();
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect(wrapper.text()).toContain("2026-11-18");
  });

  it("links only suggested dates accepted by the create form", async () => {
    const { backend, options, router } = await setup("/workday-calendar");
    queueCalendarLoad(backend, [], ["2026-11-16", "2026-11-18"]);
    const wrapper = mount(AttendanceWorkdayCalendarPage, options);
    await flushPromises();

    const eligible = wrapper.get(
      'a[href="/attendance/create?date=2026-11-16"]',
    );
    expect(eligible.attributes("aria-label")).toContain("2026-11-16");
    expect(
      wrapper.find('a[href="/attendance/create?date=2026-11-18"]').exists(),
    ).toBe(false);
    await eligible.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe(AttendanceRouteName.CREATE);
    expect(router.currentRoute.value.query.date).toBe("2026-11-16");
  });

  it("shows prior-year suggestions without a create link", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
    const { options } = await setup("/workday-calendar");
    const wrapper = mount(AttendanceWorkdayCalendar, {
      ...options,
      props: {
        month: "2025-11",
        exceptions: [],
        entries: [],
        missedSuggestions: ["2025-11-16"],
        allDataReady: true,
      },
    });

    expect(wrapper.text()).toContain(t("missedCheckInSuggested"));
    expect(wrapper.find('a[href*="date=2025-11-16"]').exists()).toBe(false);
  });
});

describe("AttendanceWorkdayExceptionCreatePage", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-17T02:00:00Z"));
    dependencies.access.mockResolvedValue(true);
  });

  it("preserves input after failure and navigates after confirmed creation", async () => {
    const { backend, modal, router, options } = await setup(
      "/workday-exceptions/create",
    );
    modal.confirm.mockResolvedValue(true);
    backend.post.mockResolvedValueOnce(
      BackendApiResult.err(new Error("offline")),
    );
    const wrapper = mount(AttendanceWorkdayExceptionCreatePage, options);
    await flushPromises();
    await wrapper.get('input[aria-label="Title"]').setValue("Company holiday");
    await wrapper.get('input[aria-label="Work date"]').setValue("2026-11-18");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(
      (wrapper.get('input[aria-label="Title"]').element as HTMLInputElement)
        .value,
    ).toBe("Company holiday");
    expect(router.currentRoute.value.name).toBe(
      AttendanceRouteName.WORKDAY_EXCEPTION_CREATE,
    );

    backend.post.mockResolvedValueOnce(BackendApiResult.ok(future));
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(backend.post).toHaveBeenLastCalledWith(
      "attendance/workday-exceptions",
      {
        type: WorkdayExceptionType.HOLIDAY,
        date: "2026-11-18",
        time: 0,
        title: "Company holiday",
      },
    );
    expect(router.currentRoute.value.name).toBe(
      AttendanceRouteName.WORKDAY_EXCEPTIONS,
    );
  });

  it("validates weekday rules before confirmation or API access", async () => {
    const { backend, modal, options } = await setup(
      "/workday-exceptions/create",
    );
    const wrapper = mount(AttendanceWorkdayExceptionCreatePage, options);
    await flushPromises();
    await wrapper.get('input[aria-label="Title"]').setValue("Invalid holiday");
    await wrapper.get('input[aria-label="Work date"]').setValue("2026-11-21");
    await wrapper.get("form").trigger("submit");
    await flushPromises();
    expect(wrapper.get("[role=alert]").text()).toBe(
      t("workdayExceptionDayInvalid"),
    );
    expect(modal.confirm).not.toHaveBeenCalled();
    expect(backend.post).not.toHaveBeenCalled();
  });
});

describe("AttendanceNavigation workday exceptions", () => {
  it("hides management until the permission is present", async () => {
    const { router, options } = await setup("/entries");
    const wrapper = mount(AttendanceNavigation, options);
    expect(wrapper.text()).not.toContain(t("workdayExceptions"));
    useAuthStore().userSpecialPermissions = [makeUserSpecialPermission()];
    await nextTick();
    const link = wrapper
      .findAll("button")
      .find((button) => button.text() === t("workdayExceptions"))!;
    await link.trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe(
      AttendanceRouteName.WORKDAY_EXCEPTIONS,
    );
    await router.push("/workday-exceptions/create");
    await nextTick();
    expect(link.attributes("aria-current")).toBe("page");
  });

  it("shows the calendar without the management permission", async () => {
    const { router, options } = await setup("/entries");
    const wrapper = mount(AttendanceNavigation, options);
    expect(wrapper.text()).toContain(t("workdayCalendar"));
    expect(wrapper.text()).not.toContain(t("workdayExceptions"));
    await wrapper
      .findAll("button")
      .find((button) => button.text() === t("workdayCalendar"))!
      .trigger("click");
    await flushPromises();
    expect(router.currentRoute.value.name).toBe(
      AttendanceRouteName.WORKDAY_CALENDAR,
    );
  });
});

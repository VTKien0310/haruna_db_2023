import { beforeEach, describe, expect, it } from "vitest";
import { AttendanceForecastService } from "@/modules/attendance/services/AttendanceForecastService";
import { AttendanceFormService } from "@/modules/attendance/services/AttendanceFormService";
import { AttendancePresentationService } from "@/modules/attendance/services/AttendancePresentationService";
import { AttendanceService } from "@/modules/attendance/services/AttendanceService";
import { useAttendanceStore } from "@/modules/attendance/AttendanceStore";
import {
  BackendApiError,
  BackendApiResult,
} from "@/ports/backend/BackendPortTypes";
import { makeBackendFake } from "../../fakes/BackendFake";
import { makeModal, makeToast } from "../../fakes/Collaborators";
import { savingsForecast, usageForecast } from "./AttendanceFixtures";

describe("AttendanceForecastService", () => {
  let backend: ReturnType<typeof makeBackendFake>;
  let service: AttendanceForecastService;
  let forms: AttendanceFormService;

  beforeEach(() => {
    backend = makeBackendFake();
    forms = new AttendanceFormService(new AttendancePresentationService());
    service = new AttendanceForecastService(backend.port, forms);
    useAttendanceStore().state.owner = "owner";
  });

  it("loads the current PTO forecast", async () => {
    backend.get.mockResolvedValue(BackendApiResult.ok(usageForecast()));

    expect(await service.loadForecast()).toBe(true);
    expect(backend.get).toHaveBeenCalledWith("pto/banks/current/forecast");
    expect(useAttendanceStore().state.forecast).toEqual(usageForecast());
    expect(useAttendanceStore().state.forecastStatus).toBe("ready");
  });

  it("distinguishes a missing PTO bank from other errors", async () => {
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
      );

    expect(await service.loadForecast()).toBe(false);
    expect(useAttendanceStore().state.forecast).toBeNull();
    expect(useAttendanceStore().state.forecastStatus).toBe("ready");
    expect(await service.loadForecast()).toBe(false);
    expect(useAttendanceStore().state.forecastStatus).toBe("error");
  });

  it("sends half-day targets as minutes", async () => {
    backend.get.mockResolvedValue(BackendApiResult.ok(usageForecast()));
    await service.loadForecast();
    backend.post.mockResolvedValue(BackendApiResult.ok(savingsForecast()));

    expect(await service.calculateSavings("3.5")).toBe(true);
    expect(backend.post).toHaveBeenCalledWith(
      "pto/banks/current/savings-forecast",
      { target_balance: 1680 },
    );
    expect(useAttendanceStore().state.savingsForecast).toEqual(
      savingsForecast(),
    );
  });

  it("does not send an invalid target", async () => {
    backend.get.mockResolvedValue(BackendApiResult.ok(usageForecast()));
    await service.loadForecast();

    expect(await service.calculateSavings("0.25")).toBe(false);
    expect(backend.post).not.toHaveBeenCalled();
    expect(useAttendanceStore().state.savingsStatus).toBe("idle");
  });

  it("refreshes the usage balance after an unreachable target", async () => {
    const refreshed = usageForecast({ remaining_balance: 1200 });
    backend.get
      .mockResolvedValueOnce(BackendApiResult.ok(usageForecast()))
      .mockResolvedValueOnce(BackendApiResult.ok(refreshed));
    await service.loadForecast();
    backend.post.mockResolvedValue(
      BackendApiResult.ok(
        savingsForecast({
          remaining_balance: 1200,
          target_reachable: 0,
          recommended_usage: { per_workday: 0, per_week: 0, per_month: 0 },
        }),
      ),
    );

    expect(await service.calculateSavings("3.5")).toBe(true);
    expect(backend.get).toHaveBeenCalledTimes(2);
    expect(useAttendanceStore().state.forecast).toEqual(refreshed);
    expect(useAttendanceStore().state.savingsForecast?.target_reachable).toBe(
      0,
    );
  });

  it("drops savings results when a later forecast has a different balance", async () => {
    backend.get
      .mockResolvedValueOnce(BackendApiResult.ok(usageForecast()))
      .mockResolvedValueOnce(
        BackendApiResult.ok(usageForecast({ remaining_balance: 1200 })),
      );
    await service.loadForecast();
    backend.post.mockResolvedValue(BackendApiResult.ok(savingsForecast()));
    await service.calculateSavings("3.5");

    await service.loadForecast();
    expect(useAttendanceStore().state.savingsForecast).toBeNull();
    expect(useAttendanceStore().state.savingsStatus).toBe("idle");
  });

  it("ignores an older forecast request", async () => {
    let resolve!: (result: BackendApiResult<unknown, Error>) => void;
    backend.get
      .mockReturnValueOnce(
        new Promise((complete) => {
          resolve = complete;
        }),
      )
      .mockResolvedValueOnce(
        BackendApiResult.ok(usageForecast({ remaining_balance: 2400 })),
      );
    const oldRequest = service.loadForecast();

    expect(await service.loadForecast()).toBe(true);
    resolve(BackendApiResult.ok(usageForecast()));

    expect(await oldRequest).toBe(false);
    expect(useAttendanceStore().state.forecast?.remaining_balance).toBe(2400);
  });

  it("ignores a response after the attendance account changes", async () => {
    let resolve!: (result: BackendApiResult<unknown, Error>) => void;
    backend.get.mockReturnValue(
      new Promise((complete) => {
        resolve = complete;
      }),
    );
    const pending = service.loadForecast();
    const attendance = new AttendanceService(
      backend.port,
      makeToast().service,
      new AttendancePresentationService(),
      forms,
      makeModal().service,
    );
    attendance.resetSession("next-owner");
    resolve(BackendApiResult.ok(usageForecast()));

    expect(await pending).toBe(false);
    expect(useAttendanceStore().state.forecast).toBeNull();
    expect(useAttendanceStore().state.owner).toBe("next-owner");
  });
});

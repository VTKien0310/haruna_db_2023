import type { BackendPort } from "@/ports/backend/BackendPort";
import { BackendApiError } from "@/ports/backend/BackendPortTypes";
import { useAttendanceStore } from "../AttendanceStore";
import type {
  PtoSavingsForecast,
  PtoUsageForecast,
} from "../AttendanceEntities";
import { AttendanceFormService } from "./AttendanceFormService";

export class AttendanceForecastService {
  constructor(
    private readonly backend: BackendPort,
    private readonly forms: AttendanceFormService,
  ) {}

  private current(state: ReturnType<typeof useAttendanceStore>["state"]) {
    return useAttendanceStore().state === state;
  }

  async loadForecast(preserveSavings?: PtoSavingsForecast): Promise<boolean> {
    const state = useAttendanceStore().state;
    if (!state.owner) return false;
    const request = ++state.requests.forecast;
    const preservingSavings = () =>
      preserveSavings != null && state.savingsForecast === preserveSavings;
    const fail = (missingBank: boolean) => {
      if (preservingSavings()) {
        state.forecastStatus = "error";
        return false;
      }
      state.forecast = null;
      state.forecastStatus = missingBank ? "ready" : "error";
      state.savingsForecast = null;
      state.savingsStatus = "idle";
      return false;
    };
    state.forecastStatus = "loading";
    try {
      const result = await this.backend.get<PtoUsageForecast>(
        "pto/banks/current/forecast",
      );
      if (!this.current(state) || request !== state.requests.forecast)
        return false;
      if (result.isErr()) {
        const error = result.unwrapErr();
        return fail(
          error instanceof BackendApiError &&
            error.code === "pto_bank_not_found",
        );
      }
      const forecast = result.unwrap();
      state.forecast = forecast;
      state.forecastStatus = "ready";
      if (
        !preservingSavings() &&
        state.savingsForecast &&
        (state.savingsForecast.as_of !== forecast.as_of ||
          state.savingsForecast.remaining_balance !==
            forecast.remaining_balance)
      ) {
        state.savingsForecast = null;
        state.savingsStatus = "idle";
      }
      return true;
    } catch {
      if (this.current(state) && request === state.requests.forecast)
        return fail(false);
      return false;
    }
  }

  async calculateSavings(targetDays: string): Promise<boolean> {
    const state = useAttendanceStore().state;
    const forecast = state.forecast;
    if (
      !state.owner ||
      state.forecastStatus !== "ready" ||
      !forecast ||
      this.forms.validatePtoTarget(targetDays, forecast.remaining_balance)
    )
      return false;
    const request = ++state.requests.savings;
    state.savingsForecast = null;
    state.savingsStatus = "loading";
    try {
      const result = await this.backend.post<PtoSavingsForecast>(
        "pto/banks/current/savings-forecast",
        {
          target_balance: this.forms.ptoTargetMinutes(targetDays),
        },
      );
      if (!this.current(state) || request !== state.requests.savings)
        return false;
      if (result.isErr()) {
        const error = result.unwrapErr();
        if (
          error instanceof BackendApiError &&
          error.code === "pto_bank_not_found"
        ) {
          state.forecast = null;
          state.forecastStatus = "ready";
          state.savingsForecast = null;
          state.savingsStatus = "idle";
        } else {
          state.savingsForecast = null;
          state.savingsStatus = "error";
        }
        return false;
      }
      const savingsForecast = result.unwrap();
      state.savingsForecast = savingsForecast;
      state.savingsStatus = "ready";
      if (savingsForecast.target_reachable === 0) {
        await this.loadForecast(state.savingsForecast);
        return this.current(state) && request === state.requests.savings;
      }
      return true;
    } catch {
      if (this.current(state) && request === state.requests.savings) {
        state.savingsForecast = null;
        state.savingsStatus = "error";
      }
      return false;
    }
  }
}

import type { AttendanceEntry, LoadStatus } from "./AttendanceTypes";
import { defineStore } from "pinia";
import { ref } from "vue";
import {
  type PtoBank,
  type PtoSavingsForecast,
  type PtoTransaction,
  type PtoUsageForecast,
  type Row,
} from "./AttendanceEntities";
export const useAttendanceStore = defineStore("attendance", () => {
  const state = ref({
    owner: "",
    epoch: 0,
    revision: 0,
    saving: false,
    requests: {
      dashboard: 0,
      ledger: 0,
      list: 0,
      detail: 0,
      missed: 0,
      workdayExceptions: 0,
      calendarEntries: 0,
      forecast: 0,
      savings: 0,
    },
    today: "",
    todayEntries: [] as AttendanceEntry[],
    exceptions: [] as Row<"workday_exceptions">[],
    workStart: "",
    bank: null as PtoBank | null,
    forecast: null as PtoUsageForecast | null,
    forecastStatus: "idle" as LoadStatus,
    savingsForecast: null as PtoSavingsForecast | null,
    savingsStatus: "idle" as LoadStatus,
    dashboardStatus: "idle" as LoadStatus,
    banks: [] as PtoBank[],
    year: "",
    transactions: [] as PtoTransaction[],
    ledgerStatus: "idle" as LoadStatus,
    entries: [] as AttendanceEntry[],
    count: 0,
    listStatus: "idle" as LoadStatus,
    detail: null as AttendanceEntry | null,
    detailTransactions: [] as PtoTransaction[],
    detailStatus: "idle" as LoadStatus,
    missed: [] as string[],
    missedStatus: "idle" as LoadStatus,
    workdayExceptions: [] as Row<"workday_exceptions">[],
    workdayExceptionsStatus: "idle" as LoadStatus,
    calendarMonth: "",
    calendarEntries: [] as AttendanceEntry[],
    calendarEntriesStatus: "idle" as LoadStatus,
    deletingWorkdayException: "",
  });
  return { state };
});

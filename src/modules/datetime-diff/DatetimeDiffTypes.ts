export enum DatetimeDiffMode {
  DATE = "date",
  DATETIME = "datetime",
}

export enum DatetimeDiffDirection {
  AFTER = "after",
  BEFORE = "before",
  SAME = "same",
}

export interface DatetimeDiffBreakdown {
  years: number;
  months: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface DatetimeDiffTotals {
  weeks: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export interface DatetimeDiffResult {
  direction: DatetimeDiffDirection;
  breakdown: DatetimeDiffBreakdown;
  totals: DatetimeDiffTotals;
}

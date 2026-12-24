import dayjs, { type Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import {
  DatetimeDiffDirection,
  DatetimeDiffMode,
  type DatetimeDiffBreakdown,
  type DatetimeDiffResult,
  type DatetimeDiffTotals,
} from "../DatetimeDiffTypes";
import { TimezoneConversionService } from "@/modules/timezone/services/TimezoneConversionService";

dayjs.extend(utc);

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const DATETIME_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/;
const MILLISECONDS_PER_SECOND = 1_000;
const MILLISECONDS_PER_MINUTE = 60 * MILLISECONDS_PER_SECOND;
const MILLISECONDS_PER_HOUR = 60 * MILLISECONDS_PER_MINUTE;
const MILLISECONDS_PER_DAY = 24 * MILLISECONDS_PER_HOUR;
const MILLISECONDS_PER_WEEK = 7 * MILLISECONDS_PER_DAY;

const CALENDAR_UNITS = [
  { unit: "year", breakdownUnit: "years" },
  { unit: "month", breakdownUnit: "months" },
  { unit: "day", breakdownUnit: "days" },
] as const;
type CalendarUnit = (typeof CALENDAR_UNITS)[number]["unit"];

export class DatetimeDiffCalculationService {
  constructor(private readonly timezoneService: TimezoneConversionService) {}

  toInstant(
    value: string,
    timezone: string,
    mode: DatetimeDiffMode,
  ): Dayjs | null {
    const wallClock = this.parseWallClock(value, mode);
    const resolvedTimezone = this.timezoneService.resolveTimezone(timezone);
    if (!wallClock || !resolvedTimezone) {
      return null;
    }

    return this.timezoneService.resolveZonedWallClock(
      wallClock,
      resolvedTimezone,
    );
  }

  convertValue(value: string, mode: DatetimeDiffMode): string {
    if (!value) {
      return "";
    }

    if (mode === DatetimeDiffMode.DATETIME) {
      return DATE_PATTERN.test(value) ? `${value}T00:00:00` : value;
    }

    return value.slice(0, 10);
  }

  calculate(
    start: Dayjs,
    end: Dayjs,
    startTimezone: string,
  ): DatetimeDiffResult {
    const startMilliseconds = start.valueOf();
    const endMilliseconds = end.valueOf();
    const direction =
      startMilliseconds === endMilliseconds
        ? DatetimeDiffDirection.SAME
        : endMilliseconds > startMilliseconds
          ? DatetimeDiffDirection.AFTER
          : DatetimeDiffDirection.BEFORE;
    const earlier = Math.min(startMilliseconds, endMilliseconds);
    const later = Math.max(startMilliseconds, endMilliseconds);

    return {
      direction,
      breakdown: this.calculateBreakdown(earlier, later, startTimezone),
      totals: this.calculateTotals(later - earlier),
    };
  }

  calculateWallClock(
    startValue: string,
    endValue: string,
    mode: DatetimeDiffMode,
  ): DatetimeDiffResult | null {
    const start = this.parseWallClock(startValue, mode);
    const end = this.parseWallClock(endValue, mode);
    if (!start || !end) {
      return null;
    }

    return this.calculate(start, end, "UTC");
  }

  private calculateBreakdown(
    earlier: number,
    later: number,
    timezone: string,
  ): DatetimeDiffBreakdown {
    const laterWallClock = this.timezoneService.getZonedWallClock(
      later,
      timezone,
    );
    const breakdown: DatetimeDiffBreakdown = {
      years: 0,
      months: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    };
    let calendarInstant = earlier;
    let calendarWallClock = this.timezoneService.getZonedWallClock(
      earlier,
      timezone,
    );

    for (const { unit, breakdownUnit } of CALENDAR_UNITS) {
      // Measure from a fixed date for this unit and try the latest anniversary
      // first so that clamping and intermediate DST gaps cannot shift it.
      const maximum = this.calendarDistance(
        calendarWallClock,
        laterWallClock,
        unit,
      );
      for (let amount = maximum; amount > 0; amount -= 1) {
        const candidateWallClock = calendarWallClock.add(amount, unit);
        const candidate = this.timezoneService
          .resolveZonedWallClock(candidateWallClock, timezone)
          ?.valueOf();
        if (candidate === undefined || candidate > later) {
          continue;
        }
        if (candidate <= calendarInstant) {
          break;
        }

        calendarInstant = candidate;
        calendarWallClock = candidateWallClock;
        breakdown[breakdownUnit] = amount;
        break;
      }
    }

    const remainingSeconds = Math.floor(
      (later - calendarInstant) / MILLISECONDS_PER_SECOND,
    );
    breakdown.hours = Math.floor(remainingSeconds / 3_600);
    breakdown.minutes = Math.floor((remainingSeconds % 3_600) / 60);
    breakdown.seconds = remainingSeconds % 60;

    return breakdown;
  }

  private calendarDistance(
    start: Dayjs,
    end: Dayjs,
    unit: CalendarUnit,
  ): number {
    const years = end.year() - start.year();
    switch (unit) {
      case "year":
        return years;
      case "month":
        return years * 12 + end.month() - start.month();
      case "day":
        return (
          Math.floor(end.valueOf() / MILLISECONDS_PER_DAY) -
          Math.floor(start.valueOf() / MILLISECONDS_PER_DAY)
        );
    }
  }

  private parseWallClock(value: string, mode: DatetimeDiffMode): Dayjs | null {
    const match =
      mode === DatetimeDiffMode.DATE
        ? DATE_PATTERN.exec(value)
        : DATETIME_PATTERN.exec(value);
    if (!match) {
      return null;
    }

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const hour = Number(match[4] ?? 0);
    const minute = Number(match[5] ?? 0);
    const second = Number(match[6] ?? 0);
    const millisecond = Number((match[7] ?? "").padEnd(3, "0") || 0);
    const date = new Date(0);
    date.setUTCFullYear(year, month - 1, day);
    date.setUTCHours(hour, minute, second, millisecond);

    if (
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day ||
      date.getUTCHours() !== hour ||
      date.getUTCMinutes() !== minute ||
      date.getUTCSeconds() !== second ||
      date.getUTCMilliseconds() !== millisecond
    ) {
      return null;
    }

    return dayjs.utc(date);
  }

  private calculateTotals(absoluteMilliseconds: number): DatetimeDiffTotals {
    return {
      weeks: Math.trunc(absoluteMilliseconds / MILLISECONDS_PER_WEEK),
      days: Math.trunc(absoluteMilliseconds / MILLISECONDS_PER_DAY),
      hours: Math.trunc(absoluteMilliseconds / MILLISECONDS_PER_HOUR),
      minutes: Math.trunc(absoluteMilliseconds / MILLISECONDS_PER_MINUTE),
      seconds: Math.trunc(absoluteMilliseconds / MILLISECONDS_PER_SECOND),
    };
  }
}

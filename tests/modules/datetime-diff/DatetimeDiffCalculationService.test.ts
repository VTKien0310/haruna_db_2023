import { describe, expect, it } from "vitest";
import {
  DatetimeDiffDirection,
  DatetimeDiffMode,
} from "@/modules/datetime-diff/DatetimeDiffTypes";
import { DatetimeDiffCalculationService } from "@/modules/datetime-diff/services/DatetimeDiffCalculationService";
import { TimezoneConversionService } from "@/modules/timezone/services/TimezoneConversionService";

const timezoneService = new TimezoneConversionService();
const service = new DatetimeDiffCalculationService(timezoneService);

const toInstant = (
  value: string,
  timezone = "UTC",
  mode = DatetimeDiffMode.DATETIME,
) => {
  const instant = service.toInstant(value, timezone, mode);
  if (!instant) {
    throw new Error(`Could not parse ${value} in ${timezone}`);
  }

  return instant;
};

describe("DatetimeDiffCalculationService", () => {
  it("parses native date values at midnight in the selected timezone", () => {
    const instant = service.toInstant(
      "2025-01-31",
      "America/New_York",
      DatetimeDiffMode.DATE,
    );

    expect(instant?.toISOString()).toBe("2025-01-31T05:00:00.000Z");
  });

  it("converts values when the shared mode changes", () => {
    expect(service.convertValue("2025-01-31", DatetimeDiffMode.DATETIME)).toBe(
      "2025-01-31T00:00:00",
    );
    expect(
      service.convertValue("2025-01-31T15:45:30", DatetimeDiffMode.DATE),
    ).toBe("2025-01-31");
  });

  it("returns the date-mode calendar breakdown and elapsed totals", () => {
    const result = service.calculate(
      toInstant("2025-01-01", "UTC", DatetimeDiffMode.DATE),
      toInstant("2025-03-15", "UTC", DatetimeDiffMode.DATE),
      "UTC",
    );

    expect(result).toEqual({
      direction: DatetimeDiffDirection.AFTER,
      breakdown: {
        years: 0,
        months: 2,
        days: 14,
        hours: 0,
        minutes: 0,
        seconds: 0,
      },
      totals: {
        weeks: 10,
        days: 73,
        hours: 1_752,
        minutes: 105_120,
        seconds: 6_307_200,
      },
    });
  });

  it("reports direction without making the breakdown negative", () => {
    const result = service.calculate(
      toInstant("2025-01-03", "UTC", DatetimeDiffMode.DATE),
      toInstant("2025-01-01", "UTC", DatetimeDiffMode.DATE),
      "UTC",
    );

    expect(result.direction).toBe(DatetimeDiffDirection.BEFORE);
    expect(result.breakdown.days).toBe(2);
    expect(result.totals.days).toBe(2);
  });

  it("returns the same direction and zero difference for identical instants", () => {
    const instant = toInstant("2025-01-01T00:00:00");
    const result = service.calculate(instant, instant, "UTC");

    expect(result.direction).toBe(DatetimeDiffDirection.SAME);
    expect(result.breakdown).toEqual({
      years: 0,
      months: 0,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
    });
    expect(result.totals.seconds).toBe(0);
  });

  it("truncates totals while keeping the calendar remainder", () => {
    const result = service.calculate(
      toInstant("2025-01-01T00:00:00"),
      toInstant("2025-01-02T23:59:59"),
      "UTC",
    );

    expect(result.breakdown).toEqual({
      years: 0,
      months: 0,
      days: 1,
      hours: 23,
      minutes: 59,
      seconds: 59,
    });
    expect(result.totals).toEqual({
      weeks: 0,
      days: 1,
      hours: 47,
      minutes: 2_879,
      seconds: 172_799,
    });
  });

  it("distinguishes timezone-aware and wall-clock results across timezones", () => {
    const start = toInstant("2025-01-01T09:00:00", "Asia/Tokyo");
    const end = toInstant("2025-01-01T00:00:00", "UTC");
    const timezoneAware = service.calculate(start, end, "Asia/Tokyo");
    const wallClock = service.calculateWallClock(
      "2025-01-01T09:00:00",
      "2025-01-01T00:00:00",
      DatetimeDiffMode.DATETIME,
    );

    expect(timezoneAware.direction).toBe(DatetimeDiffDirection.SAME);
    expect(timezoneAware.totals.seconds).toBe(0);
    expect(wallClock?.direction).toBe(DatetimeDiffDirection.BEFORE);
    expect(wallClock?.breakdown.hours).toBe(9);
    expect(wallClock?.totals.hours).toBe(9);
  });

  it("shows the timezone-aware and wall-clock totals across a DST change", () => {
    const startValue = "2025-03-08T12:00:00";
    const endValue = "2025-03-09T12:00:00";
    const timezoneAware = service.calculate(
      toInstant(startValue, "America/New_York"),
      toInstant(endValue, "America/New_York"),
      "America/New_York",
    );
    const wallClock = service.calculateWallClock(
      startValue,
      endValue,
      DatetimeDiffMode.DATETIME,
    );

    expect(timezoneAware.breakdown.days).toBe(1);
    expect(timezoneAware.totals.hours).toBe(23);
    expect(wallClock?.breakdown.days).toBe(1);
    expect(wallClock?.totals.hours).toBe(24);
  });

  it("uses month-end clamping and leap-day calendar stepping", () => {
    const monthEnd = service.calculate(
      toInstant("2025-01-31", "UTC", DatetimeDiffMode.DATE),
      toInstant("2025-02-28", "UTC", DatetimeDiffMode.DATE),
      "UTC",
    );
    const leapDay = service.calculate(
      toInstant("2024-02-29", "UTC", DatetimeDiffMode.DATE),
      toInstant("2025-02-28", "UTC", DatetimeDiffMode.DATE),
      "UTC",
    );

    expect(monthEnd.breakdown.months).toBe(1);
    expect(monthEnd.breakdown.days).toBe(0);
    expect(leapDay.breakdown.years).toBe(1);
    expect(leapDay.breakdown.days).toBe(0);
  });

  it.each([
    ["2025-01-31", "2025-03-31", 0, 2, 59],
    ["2020-02-29", "2024-02-29", 4, 0, 1_461],
  ])(
    "keeps the calendar anniversary from %s to %s",
    (startValue, endValue, years, months, elapsedDays) => {
      const timezoneAware = service.calculate(
        toInstant(startValue, "UTC", DatetimeDiffMode.DATE),
        toInstant(endValue, "UTC", DatetimeDiffMode.DATE),
        "UTC",
      );
      const wallClock = service.calculateWallClock(
        startValue,
        endValue,
        DatetimeDiffMode.DATE,
      );

      expect(timezoneAware.breakdown).toEqual({
        years,
        months,
        days: 0,
        hours: 0,
        minutes: 0,
        seconds: 0,
      });
      expect(timezoneAware.totals.days).toBe(elapsedDays);
      expect(wallClock).toEqual(timezoneAware);
    },
  );

  it("counts calendar days across a missing intermediate anniversary", () => {
    const timezone = "America/New_York";
    const startValue = "2025-03-08T02:30";
    const endValue = "2025-03-10T02:30";
    const timezoneAware = service.calculate(
      toInstant(startValue, timezone),
      toInstant(endValue, timezone),
      timezone,
    );
    const wallClock = service.calculateWallClock(
      startValue,
      endValue,
      DatetimeDiffMode.DATETIME,
    );

    expect(timezoneAware.breakdown).toMatchObject({ days: 2, hours: 0 });
    expect(timezoneAware.totals.hours).toBe(47);
    expect(wallClock?.breakdown).toEqual(timezoneAware.breakdown);
    expect(wallClock?.totals.hours).toBe(48);
  });

  it("leaves elapsed hours when the last calendar anniversary is missing", () => {
    const timezone = "America/New_York";
    const result = service.calculate(
      toInstant("2025-03-08T02:30", timezone),
      toInstant("2025-03-09T03:30", timezone),
      timezone,
    );

    expect(result.breakdown).toMatchObject({ days: 0, hours: 24 });
    expect(result.totals.hours).toBe(24);
  });

  it("rejects DST gaps for timezone-aware values but keeps the wall-clock result", () => {
    const gapValue = "2025-03-09T02:30:00";

    expect(
      service.toInstant(
        gapValue,
        "America/New_York",
        DatetimeDiffMode.DATETIME,
      ),
    ).toBeNull();
    expect(
      service.calculateWallClock(
        gapValue,
        "2025-03-09T03:30:00",
        DatetimeDiffMode.DATETIME,
      )?.totals.hours,
    ).toBe(1);
  });

  it("resolves a repeated wall time to the earlier instant", () => {
    const instant = service.toInstant(
      "2025-11-02T01:30:00",
      "America/New_York",
      DatetimeDiffMode.DATETIME,
    );

    expect(instant?.toISOString()).toBe("2025-11-02T05:30:00.000Z");
  });

  it.each([
    ["2025-02-29", DatetimeDiffMode.DATE],
    ["2025-13-01", DatetimeDiffMode.DATE],
    ["2025-01-01T24:00", DatetimeDiffMode.DATETIME],
    ["2025-01-01 12:00", DatetimeDiffMode.DATETIME],
    ["", DatetimeDiffMode.DATETIME],
  ] as const)("rejects malformed input %s", (value, mode) => {
    expect(service.toInstant(value, "UTC", mode)).toBeNull();
  });

  it("returns no wall-clock result for empty or malformed values", () => {
    expect(
      service.calculateWallClock("", "2025-01-01", DatetimeDiffMode.DATE),
    ).toBeNull();
    expect(
      service.calculateWallClock(
        "2025-02-30",
        "2025-03-01",
        DatetimeDiffMode.DATE,
      ),
    ).toBeNull();
  });
});

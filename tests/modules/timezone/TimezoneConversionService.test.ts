import { afterEach, describe, expect, it, vi } from "vitest";
import dayjs from "dayjs";
import { TimezoneConversionService } from "@/modules/timezone/services/TimezoneConversionService";
import { TimezoneOutputFormat } from "@/modules/timezone/TimezoneEntities";

const service = new TimezoneConversionService();
const now = dayjs.utc("2025-11-17T20:00:00Z");
const weekdayReference = dayjs.utc("2026-01-01T12:00:00Z"); // Thursday

afterEach(() => {
  vi.restoreAllMocks();
});

describe("TimezoneConversionService", () => {
  it("parses an ISO timestamp with an offset", () => {
    const parsed = service.parse(
      "2025-11-17T15:30:00-08:00",
      "Asia/Tokyo",
      now,
    );

    expect(parsed?.instant.toISOString()).toBe("2025-11-17T23:30:00.000Z");
    expect(parsed?.detectedTimezone).toEqual({
      kind: "offset",
      offsetMinutes: -480,
      label: "UTC-08:00",
    });
  });

  it("uses a space-separated negative offset instead of the selected source", () => {
    const parsed = service.parse("2025-11-17 15:30 -08:00", "UTC", now);

    expect(parsed?.instant.toISOString()).toBe("2025-11-17T23:30:00.000Z");
    expect(parsed?.detectedTimezone).toEqual({
      kind: "offset",
      offsetMinutes: -480,
      label: "UTC-08:00",
    });
  });

  it("uses a negative offset attached to a space-separated timestamp", () => {
    const parsed = service.parse(
      "2025-11-17 15:30-05:30",
      "Asia/Ho_Chi_Minh",
      now,
    );

    expect(parsed?.instant.toISOString()).toBe("2025-11-17T21:00:00.000Z");
    expect(parsed?.detectedTimezone).toEqual({
      kind: "offset",
      offsetMinutes: -330,
      label: "UTC-05:30",
    });
  });

  it("uses an embedded IANA timezone instead of the selected source", () => {
    const parsed = service.parse(
      "2025-11-17 15:30 asia/tokyo",
      "America/New_York",
      now,
    );

    expect(parsed?.instant.toISOString()).toBe("2025-11-17T06:30:00.000Z");
    expect(parsed?.detectedTimezone).toEqual({
      kind: "iana",
      timezone: "Asia/Tokyo",
    });
  });

  it("rejects an unrecognized embedded IANA timezone", () => {
    expect(
      service.parse("2026-01-15 15:30 Asia/Tokyoo", "America/New_York", now),
    ).toBeNull();
  });

  it.each(["Asia/Ho_Chi_Minh", "Asia/Saigon"])(
    "reports the preferred id for an embedded Vietnam zone: %s",
    (timezone) => {
      const parsed = service.parse(`2026-01-01 12:00 ${timezone}`, "UTC", now);

      expect(parsed?.instant.toISOString()).toBe("2026-01-01T05:00:00.000Z");
      expect(parsed?.detectedTimezone).toEqual({
        kind: "iana",
        timezone: "Asia/Ho_Chi_Minh",
      });
    },
  );

  it("accepts embedded IANA aliases omitted from the picker list", () => {
    const pickerTimezones = Intl.supportedValuesOf("timeZone").filter(
      (timezone) => timezone !== "Europe/Kyiv",
    );
    vi.spyOn(Intl, "supportedValuesOf").mockReturnValue(pickerTimezones);

    const parsed = service.parse("2026-01-01 12:00 Europe/Kyiv", "UTC", now);

    expect(parsed?.instant.toISOString()).toBe("2026-01-01T10:00:00.000Z");
    expect(parsed?.detectedTimezone).toEqual({
      kind: "iana",
      timezone: service.resolveTimezone("Europe/Kyiv"),
    });
  });

  it("detects timezone abbreviations and uses their local date", () => {
    const parsed = service.parse("3pm PST", "Asia/Tokyo", now);

    expect(parsed?.instant.toISOString()).toBe("2025-11-17T23:00:00.000Z");
    expect(parsed?.detectedTimezone).toEqual({
      kind: "offset",
      offsetMinutes: -480,
      label: "PST (UTC-08:00)",
    });
  });

  it("uses the embedded numeric offset as the effective timezone", () => {
    const parsed = service.parse(
      "2025-11-17 15:30 UTC+09:00",
      "America/New_York",
      now,
    );

    expect(parsed?.instant.toISOString()).toBe("2025-11-17T06:30:00.000Z");
    expect(parsed?.detectedTimezone).toEqual({
      kind: "offset",
      offsetMinutes: 540,
      label: "UTC+09:00",
    });
  });

  it("uses midnight for date-only input in the source timezone", () => {
    const parsed = service.parse("2025-11-17", "Asia/Tokyo", now);

    expect(parsed?.instant.toISOString()).toBe("2025-11-16T15:00:00.000Z");
  });

  it.each([
    {
      input: "this evening",
      expected: "2025-11-17T20:00:00.000Z",
    },
    {
      input: "tomorrow morning",
      expected: "2025-11-18T06:00:00.000Z",
    },
  ])("keeps Chrono's implied time of day for $input", ({ input, expected }) => {
    const parsed = service.parse(input, "UTC", now);

    expect(parsed?.instant.toISOString()).toBe(expected);
  });

  it("uses today's source-zone date for time-only input", () => {
    const parsed = service.parse("15:30", "Asia/Tokyo", now);

    expect(parsed?.instant.toISOString()).toBe("2025-11-18T06:30:00.000Z");
  });

  it("keeps the date Chrono resolves for weekday expressions", () => {
    expect(
      service
        .parse("Friday at 5pm", "UTC", weekdayReference)
        ?.instant.toISOString(),
    ).toBe("2026-01-02T17:00:00.000Z");
    expect(
      service
        .parse("next Friday at 5pm", "UTC", weekdayReference)
        ?.instant.toISOString(),
    ).toBe("2026-01-09T17:00:00.000Z");
  });

  it("resolves weekday expressions in the effective timezone", () => {
    expect(
      service
        .parse("Friday at 5pm", "Asia/Tokyo", weekdayReference)
        ?.instant.toISOString(),
    ).toBe("2026-01-02T08:00:00.000Z");
    expect(
      service.parse("friday", "UTC", weekdayReference)?.instant.toISOString(),
    ).toBe("2026-01-02T00:00:00.000Z");
  });

  it("keeps the reference date for time-only input without a weekday", () => {
    const parsed = service.parse("5pm", "UTC", weekdayReference);

    expect(parsed?.instant.toISOString()).toBe("2026-01-01T17:00:00.000Z");
  });

  it("resolves relative times by elapsed duration across daylight-saving changes", () => {
    const daylightSavingReference = dayjs.utc("2026-03-08T06:30:00Z");
    const selected = service.parse(
      "in 2 hours",
      "America/New_York",
      daylightSavingReference,
    );
    const typed = service.parse(
      "in 2 hours America/New_York",
      "UTC",
      daylightSavingReference,
    );

    expect(selected?.instant.toISOString()).toBe("2026-03-08T08:30:00.000Z");
    expect(selected?.detectedTimezone).toBeNull();
    expect(typed?.instant.toISOString()).toBe("2026-03-08T08:30:00.000Z");
    expect(typed?.detectedTimezone).toEqual({
      kind: "iana",
      timezone: "America/New_York",
    });
  });

  it.each([
    {
      input: "2026-03-08 02:30 America/New_York",
      sourceTimezone: "UTC",
    },
    {
      input: "2026-03-08 02:30",
      sourceTimezone: "America/New_York",
    },
  ])(
    "rejects a nonexistent local time in a daylight-saving gap: $input",
    ({ input, sourceTimezone }) => {
      vi.stubEnv("TZ", "America/New_York");

      expect(service.parse(input, sourceTimezone, now)).toBeNull();
    },
  );

  it("accepts an existing local time after a daylight-saving gap", () => {
    const parsed = service.parse(
      "2026-03-08 03:30 America/New_York",
      "UTC",
      now,
    );

    expect(parsed?.instant.toISOString()).toBe("2026-03-08T07:30:00.000Z");
  });

  it("resolves and formats IANA times independently of browser DST gaps", () => {
    vi.stubEnv("TZ", "America/New_York");
    const parsed = service.parse("2026-03-08 02:30 Asia/Tokyo", "UTC", now);

    expect(parsed?.instant.toISOString()).toBe("2026-03-07T17:30:00.000Z");
    expect(
      service.format(
        parsed!.instant,
        "Asia/Tokyo",
        TimezoneOutputFormat.ISO_8601,
        "en-US",
      ),
    ).toBe("2026-03-08T02:30:00+09:00");
    expect(
      service.format(
        parsed!.instant,
        "Asia/Tokyo",
        TimezoneOutputFormat.RFC_2822,
        "en-US",
      ),
    ).toBe("Sun, 08 Mar 2026 02:30:00 +0900");
  });

  it.each(["2026-07-01T00:00:00Z", "2026-12-01T00:00:00Z"])(
    "uses the earlier instant for a repeated wall time with system date %s",
    (systemDate) => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date(systemDate));

      const parsed = service.parse("2026-11-01 01:30 America/New_York", "UTC");

      expect(parsed?.instant.toISOString()).toBe("2026-11-01T05:30:00.000Z");
    },
  );

  it.each(["2026-07-01 10:00Z", "2026-07-01 10:00 Z", "2026-07-01 10:00z"])(
    "treats a trailing UTC designator as UTC: %s",
    (input) => {
      const parsed = service.parse(input, "America/New_York", now);

      expect(parsed?.instant.toISOString()).toBe("2026-07-01T10:00:00.000Z");
      expect(parsed?.detectedTimezone).toEqual({
        kind: "offset",
        offsetMinutes: 0,
        label: "UTC+00:00",
      });
    },
  );

  it.each([
    {
      input: "2026-11-01T01:30:00-05:00[America/New_York]",
      expected: "2026-11-01T06:30:00.000Z",
    },
    {
      input: "2026-11-01T01:30:00-04:00[America/New_York]",
      expected: "2026-11-01T05:30:00.000Z",
    },
    {
      input: "2026-11-01 01:30 -05:00 America/New_York",
      expected: "2026-11-01T06:30:00.000Z",
    },
  ])(
    "uses an explicit offset to pick the instant of a named zone: $input",
    ({ input, expected }) => {
      const parsed = service.parse(input, "UTC", now);

      expect(parsed?.instant.toISOString()).toBe(expected);
      expect(parsed?.detectedTimezone).toEqual({
        kind: "iana",
        timezone: "America/New_York",
      });
    },
  );

  it.each([
    "2026-07-01T10:00:00+09:00[America/New_York]",
    "2026-07-01 10:00Z America/New_York",
    "2026-07-01T10:00:00-05:00Z",
  ])("rejects conflicting explicit offsets: %s", (input) => {
    expect(service.parse(input, "UTC", now)).toBeNull();
  });

  it.each(["", "   ", "not a date or time"])(
    "returns null when the input cannot be parsed: %j",
    (input) => {
      expect(service.parse(input, "UTC", now)).toBeNull();
    },
  );

  it.each(["2025-11-17 15:99", "2025-11-17 25:00", "2025-11-17 15:30 XYZ"])(
    "rejects an unconsumed clock time or timezone: %s",
    (input) => {
      expect(service.parse(input, "UTC", now)).toBeNull();
    },
  );

  it.each([
    "2026-12-09T15:30+25:00",
    "2026-12-09T15:30+09:99",
    "2026-12-09 15:30 +25:00",
    "2026-12-09 15:30 +09:99",
    "2026-12-09 15:30 UTC+9:99",
  ])("rejects an invalid numeric timezone offset: %s", (input) => {
    expect(service.parse(input, "UTC", now)).toBeNull();
  });

  it("formats output in the destination timezone", () => {
    const instant = dayjs.utc("2025-11-17T06:30:00Z");
    const readable = new Intl.DateTimeFormat("en-US", {
      dateStyle: "full",
      timeStyle: "long",
      timeZone: "Asia/Tokyo",
    }).format(instant.toDate());

    expect(
      service.format(
        instant,
        "Asia/Tokyo",
        TimezoneOutputFormat.READABLE,
        "en-US",
      ),
    ).toBe(readable);
    expect(
      service.format(
        instant,
        "Asia/Tokyo",
        TimezoneOutputFormat.ISO_8601,
        "en-US",
      ),
    ).toBe("2025-11-17T15:30:00+09:00");
    expect(
      service.format(
        instant,
        "Asia/Tokyo",
        TimezoneOutputFormat.RFC_2822,
        "en-US",
      ),
    ).toBe("Mon, 17 Nov 2025 15:30:00 +0900");
    expect(
      service.format(instant, "Asia/Tokyo", TimezoneOutputFormat.UNIX, "en-US"),
    ).toBe("1763361000");
  });

  it("preserves milliseconds through an ISO 8601 parse-format round trip", () => {
    const parsed = service.parse("2025-11-17T15:30:00.123Z", "UTC", now);
    expect(parsed).not.toBeNull();

    const output = service.format(
      parsed!.instant,
      "UTC",
      TimezoneOutputFormat.ISO_8601,
      "en-US",
    );

    expect(output).toBe("2025-11-17T15:30:00.123+00:00");
    expect(service.parse(output, "UTC", now)?.instant.valueOf()).toBe(
      parsed!.instant.valueOf(),
    );
  });

  it("formats world-clock times, dates, and offsets across DST", () => {
    const january = service.formatClock(
      dayjs.utc("2025-01-15T12:00:00Z"),
      "America/New_York",
      "en-US",
    );
    const july = service.formatClock(
      dayjs.utc("2025-07-15T12:00:00Z"),
      "America/New_York",
      "en-US",
    );

    expect(january.offset).toBe("UTC-05:00");
    expect(july.offset).toBe("UTC-04:00");
    expect(january.date).toBe(
      new Intl.DateTimeFormat("en-US", {
        dateStyle: "full",
        timeZone: "America/New_York",
      }).format(new Date("2025-01-15T12:00:00Z")),
    );
  });

  it("lists IANA zones and validates world-clock selections", () => {
    const timezones = service.listTimezones();

    expect(timezones.some(({ id }) => id === "UTC")).toBe(true);
    expect(timezones.some(({ id }) => id === "Asia/Tokyo")).toBe(true);
    expect(timezones.some(({ id }) => id === "Asia/Ho_Chi_Minh")).toBe(true);
    expect(timezones.some(({ id }) => id === "Asia/Saigon")).toBe(false);
    expect(service.isValidWorldClockList(["Asia/Tokyo", "Europe/London"])).toBe(
      true,
    );
    expect(service.isValidWorldClockList(["Asia/Tokyo", "Asia/Tokyo"])).toBe(
      false,
    );
    expect(service.isValidWorldClockList(["Unknown/Zone"])).toBe(false);
    expect(
      service.isValidWorldClockList([
        "Africa/Abidjan",
        "America/Adak",
        "America/Anchorage",
        "America/Araguaina",
        "America/Argentina/La_Rioja",
        "America/Argentina/Rio_Gallegos",
        "America/Argentina/Salta",
      ]),
    ).toBe(false);
  });

  it("prefers the current id for renamed zones", () => {
    expect(service.toPreferredTimezoneId("Asia/Saigon")).toBe(
      "Asia/Ho_Chi_Minh",
    );
    expect(service.toPreferredTimezoneId("asia/saigon")).toBe(
      "Asia/Ho_Chi_Minh",
    );
    expect(service.toPreferredTimezoneId("Europe/Kyiv")).toBe("Europe/Kyiv");
    expect(service.resolveTimezone("Asia/Saigon")).toBe("Asia/Ho_Chi_Minh");
    expect(service.resolveTimezone("Asia/Ho_Chi_Minh")).toBe(
      "Asia/Ho_Chi_Minh",
    );
    expect(service.resolveTimezone("Unknown/Zone")).toBeNull();
  });

  it("detects the browser timezone and falls back to UTC when unknown", () => {
    const resolvedOptions = vi.spyOn(
      Intl.DateTimeFormat.prototype,
      "resolvedOptions",
    );
    resolvedOptions.mockReturnValue({
      timeZone: "Asia/Tokyo",
    } as ReturnType<Intl.DateTimeFormat["resolvedOptions"]>);
    expect(service.detectLocalTimezone()).toBe("Asia/Tokyo");

    resolvedOptions.mockReturnValue({
      timeZone: "Asia/Saigon",
    } as ReturnType<Intl.DateTimeFormat["resolvedOptions"]>);
    expect(service.detectLocalTimezone()).toBe("Asia/Ho_Chi_Minh");

    resolvedOptions.mockReturnValue({
      timeZone: "Unknown/Zone",
    } as ReturnType<Intl.DateTimeFormat["resolvedOptions"]>);
    expect(service.detectLocalTimezone()).toBe("UTC");
  });
});

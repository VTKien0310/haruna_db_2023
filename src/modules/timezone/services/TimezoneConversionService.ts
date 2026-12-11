import { parse as chronoParse } from "chrono-node";
import type { ParsedComponents, ParsedResult } from "chrono-node";
import dayjs, { type Dayjs } from "dayjs";
import utc from "dayjs/plugin/utc";
import { WORLD_CLOCK_MAX_TIMEZONES } from "@/modules/auth/AuthEntities";
import { TimezoneOutputFormat } from "../TimezoneEntities";
import type {
  DetectedTimezone,
  ParsedTime,
  TimezoneOption,
} from "../TimezoneTypes";

dayjs.extend(utc);

const IANA_TIMEZONE_PATTERN =
  /\b(?:[A-Za-z][A-Za-z0-9._+-]*\/[A-Za-z0-9._+-]+(?:\/[A-Za-z0-9._+-]+)*|UTC(?!\s*[+-]\d{1,2}(?::?\d{2})?))\b/gi;
const WALL_CLOCK_FORMAT = "YYYY-MM-DD HH:mm:ss.SSS";
const OFFSET_LABEL_PATTERN =
  /(?:\b(?:UTC|GMT)[+-]\d{1,2}(?::?\d{2})?|\b[A-Z]{2,5}|[+-]\d{2}:?\d{2})\s*$/i;
const TRAILING_NUMERIC_OFFSET_PATTERN =
  /(?:\b(?:UTC|GMT)\s*|\s|T?\d{1,2}:\d{2}(?::\d{1,2}(?:\.\d{1,4})?)?)([+-])(\d{1,2})(?::?(\d{2}))?[\s[\]]*$/i;
const TRAILING_UTC_DESIGNATOR_PATTERN = /([\s[\]]|^|\d)[zZ][\s[\]]*$/;
const UNCONSUMED_CLOCK_TIME_PATTERN =
  /(?:\b\d{1,2}:\d{2}(?::\d{1,2}(?:\.\d+)?)?|\b\d{1,2}\s*(?:a\.?m\.?|p\.?m\.?))\b/i;
const UNCONSUMED_NUMERIC_TIMEZONE_PATTERN =
  /(?:\b(?:UTC|GMT)(?:\s*[+-]\d{1,2}(?::?\d{2})?)?|[+-]\d{1,2}:?\d{2})\b/i;
const UNCONSUMED_TIMEZONE_ABBREVIATION_PATTERN = /\b(?:[A-Z]{2,5}|Z)\b/;
const RELATIVE_INSTANT_TAG = "result/relativeDateAndTime";
const IMPLIED_TIME_OF_DAY_TAGS = new Set([
  "casualReference/morning",
  "casualReference/afternoon",
  "casualReference/evening",
  "casualReference/tonight",
  "casualReference/noon",
  "casualReference/midnight",
]);
const MAX_TIMEZONE_OFFSET_MINUTES = 23 * 60 + 59;
const MILLISECONDS_PER_MINUTE = 60_000;
const OFFSET_PROBE_RANGE = 24 * 60 * MILLISECONDS_PER_MINUTE;
// Some engines still canonicalize renamed zones to their tzdata link, so the
// engine-reported id is mapped back to the current zone id.
const PREFERRED_TIMEZONE_IDS = new Map([["asia/saigon", "Asia/Ho_Chi_Minh"]]);

export class TimezoneConversionService {
  listTimezones(): TimezoneOption[] {
    const now = Date.now();

    return this.timezoneIds().map((timezone) => ({
      id: timezone,
      label: `${timezone} (${this.formatUtcOffset(this.getTimezoneOffset(now, timezone))})`,
    }));
  }

  detectLocalTimezone(): string {
    try {
      const localTimezone = this.toPreferredTimezoneId(
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
      const canonicalTimezone = this.timezoneIds().find(
        (timezone) => timezone.toLowerCase() === localTimezone.toLowerCase(),
      );

      return canonicalTimezone ?? "UTC";
    } catch {
      return "UTC";
    }
  }

  resolveTimezone(timezone: string): string | null {
    try {
      return this.toPreferredTimezoneId(
        new Intl.DateTimeFormat("en-US", {
          timeZone: timezone,
        }).resolvedOptions().timeZone,
      );
    } catch {
      return null;
    }
  }

  toPreferredTimezoneId(timezone: string): string {
    return PREFERRED_TIMEZONE_IDS.get(timezone.toLowerCase()) ?? timezone;
  }

  parse(
    input: string,
    sourceTimezone: string,
    now: Dayjs = dayjs(),
  ): ParsedTime | null {
    const trimmedInput = input.trim();
    if (!trimmedInput) {
      return null;
    }

    if (this.hasUnrecognizedIanaTimezone(trimmedInput)) {
      return null;
    }

    const detectedIanaTimezone = this.findIanaTimezone(trimmedInput);
    const textWithoutTimezoneToken = detectedIanaTimezone
      ? trimmedInput.replace(detectedIanaTimezone.token, " ")
      : trimmedInput;
    const hasUtcDesignator = TRAILING_UTC_DESIGNATOR_PATTERN.test(
      textWithoutTimezoneToken,
    );
    const text = hasUtcDesignator
      ? textWithoutTimezoneToken.replace(TRAILING_UTC_DESIGNATOR_PATTERN, "$1")
      : textWithoutTimezoneToken;
    const numericOffset = this.getTrailingNumericOffset(text);
    if (
      (numericOffset && !numericOffset.isValid) ||
      (numericOffset && hasUtcDesignator)
    ) {
      return null;
    }

    const declaredOffsetMinutes =
      numericOffset?.offsetMinutes ?? (hasUtcDesignator ? 0 : null);
    const referenceTimezone = detectedIanaTimezone?.timezone ?? sourceTimezone;
    const explicitOffset = detectedIanaTimezone ? null : declaredOffsetMinutes;
    const referenceOffset =
      explicitOffset ??
      this.getTimezoneOffset(now.valueOf(), referenceTimezone);
    const parseWithOffset = (offset: number) =>
      chronoParse(text, { instant: now.toDate(), timezone: offset })[0];

    const firstResult = parseWithOffset(referenceOffset);
    if (!firstResult) {
      return null;
    }

    const firstChronoOffset = this.getCertainTimezoneOffset(firstResult.start);
    const firstIsRelativeInstant = firstResult.start
      .tags()
      .has(RELATIVE_INSTANT_TAG);
    const firstOffset =
      (firstIsRelativeInstant ? null : firstChronoOffset) ?? explicitOffset;
    const parsedResult =
      !detectedIanaTimezone &&
      firstOffset !== null &&
      firstOffset !== referenceOffset
        ? (parseWithOffset(firstOffset) ?? firstResult)
        : firstResult;
    if (this.hasUnconsumedTimeOrTimezone(text, parsedResult)) {
      return null;
    }

    const isRelativeInstant = parsedResult.start
      .tags()
      .has(RELATIVE_INSTANT_TAG);
    const chronoOffset = this.getCertainTimezoneOffset(parsedResult.start);
    if (!this.isValidTimezoneOffset(chronoOffset)) {
      return null;
    }

    // Chrono reports the reference zone as a certain offset for relative
    // instants, so only wall-clock results carry an offset from the input.
    const parsedOffset = isRelativeInstant ? null : chronoOffset;
    if (
      declaredOffsetMinutes !== null &&
      parsedOffset !== null &&
      parsedOffset !== declaredOffsetMinutes
    ) {
      return null;
    }

    const timezoneOffset = parsedOffset ?? explicitOffset;
    const effectiveNow = detectedIanaTimezone
      ? this.getZonedWallClock(now.valueOf(), detectedIanaTimezone.timezone)
      : timezoneOffset !== null
        ? dayjs.utc(now.valueOf()).add(timezoneOffset, "minute")
        : this.getZonedWallClock(now.valueOf(), sourceTimezone);

    const year =
      this.getResolvedDateComponent(parsedResult.start, "year") ??
      effectiveNow.year();
    const month =
      this.getResolvedDateComponent(parsedResult.start, "month") ??
      effectiveNow.month() + 1;
    const date =
      this.getResolvedDateComponent(parsedResult.start, "day") ??
      effectiveNow.date();
    const hour = this.getTimeComponent(parsedResult.start, "hour") ?? 0;
    const minute = this.getTimeComponent(parsedResult.start, "minute") ?? 0;
    const second = this.getTimeComponent(parsedResult.start, "second") ?? 0;
    const millisecond =
      this.getTimeComponent(parsedResult.start, "millisecond") ?? 0;
    const wallClockDate = new Date(0);
    wallClockDate.setUTCFullYear(year, month - 1, date);
    wallClockDate.setUTCHours(hour, minute, second, millisecond);

    if (
      wallClockDate.getUTCFullYear() !== year ||
      wallClockDate.getUTCMonth() !== month - 1 ||
      wallClockDate.getUTCDate() !== date ||
      wallClockDate.getUTCHours() !== hour ||
      wallClockDate.getUTCMinutes() !== minute ||
      wallClockDate.getUTCSeconds() !== second ||
      wallClockDate.getUTCMilliseconds() !== millisecond
    ) {
      return null;
    }

    const wallClock = dayjs.utc(wallClockDate);
    const instant = isRelativeInstant
      ? dayjs.utc(parsedResult.date())
      : detectedIanaTimezone
        ? this.resolveZonedWallClock(
            wallClock,
            detectedIanaTimezone.timezone,
            declaredOffsetMinutes ?? parsedOffset,
          )
        : timezoneOffset !== null
          ? dayjs.utc(wallClock).subtract(timezoneOffset, "minute")
          : this.resolveZonedWallClock(wallClock, sourceTimezone);

    if (!instant) {
      return null;
    }

    let detectedTimezone: DetectedTimezone | null = null;
    if (detectedIanaTimezone) {
      detectedTimezone = {
        kind: "iana",
        timezone: detectedIanaTimezone.timezone,
      };
    } else if (timezoneOffset !== null) {
      detectedTimezone = {
        kind: "offset",
        offsetMinutes: timezoneOffset,
        label: this.getDetectedOffsetLabel(parsedResult.text, timezoneOffset),
      };
    }

    return { instant: instant.utc(), detectedTimezone };
  }

  format(
    instant: Dayjs,
    destinationTimezone: string,
    format: TimezoneOutputFormat,
    locale: string,
  ): string {
    switch (format) {
      case TimezoneOutputFormat.READABLE:
        return new Intl.DateTimeFormat(locale, {
          dateStyle: "full",
          timeStyle: "long",
          timeZone: destinationTimezone,
        }).format(instant.toDate());
      case TimezoneOutputFormat.ISO_8601: {
        const offset = this.getTimezoneOffset(
          instant.valueOf(),
          destinationTimezone,
        );
        const wallClock = dayjs.utc(instant.valueOf()).add(offset, "minute");

        const fractionalSeconds =
          wallClock.millisecond() === 0 ? "" : wallClock.format(".SSS");

        return `${wallClock.format("YYYY-MM-DDTHH:mm:ss")}${fractionalSeconds}${this.formatNumericOffset(offset)}`;
      }
      case TimezoneOutputFormat.RFC_2822: {
        const offset = this.getTimezoneOffset(
          instant.valueOf(),
          destinationTimezone,
        );
        const wallClock = dayjs.utc(instant.valueOf()).add(offset, "minute");

        return `${wallClock.locale("en").format("ddd, DD MMM YYYY HH:mm:ss")} ${this.formatNumericOffset(offset, "")}`;
      }
      case TimezoneOutputFormat.UNIX:
        return String(instant.unix());
    }
  }

  formatClock(
    now: Dayjs,
    timezone: string,
    locale: string,
  ): { time: string; date: string; offset: string } {
    const date = now.toDate();

    return {
      time: new Intl.DateTimeFormat(locale, {
        timeStyle: "medium",
        timeZone: timezone,
      }).format(date),
      date: new Intl.DateTimeFormat(locale, {
        dateStyle: "full",
        timeZone: timezone,
      }).format(date),
      offset: this.formatUtcOffset(
        this.getTimezoneOffset(date.getTime(), timezone),
      ),
    };
  }

  isValidWorldClockList(timezones: string[]): boolean {
    if (
      timezones.length > WORLD_CLOCK_MAX_TIMEZONES ||
      new Set(timezones).size !== timezones.length
    ) {
      return false;
    }

    return timezones.every(
      (timezone) => this.resolveTimezone(timezone) !== null,
    );
  }

  private timezoneIds(): string[] {
    return [
      "UTC",
      ...new Set(
        Intl.supportedValuesOf("timeZone")
          .filter((zone) => zone !== "UTC")
          .map((zone) => this.toPreferredTimezoneId(zone)),
      ),
    ];
  }

  private getTrailingNumericOffset(
    text: string,
  ): { offsetMinutes: number; isValid: boolean } | null {
    const match = text.match(TRAILING_NUMERIC_OFFSET_PATTERN);
    if (!match) {
      return null;
    }

    const hours = Number(match[2]);
    const minutes = Number(match[3] ?? 0);
    const offsetMinutes = (match[1] === "-" ? -1 : 1) * (hours * 60 + minutes);

    return {
      offsetMinutes,
      isValid: hours <= 23 && minutes <= 59,
    };
  }

  private isValidTimezoneOffset(offsetMinutes: number | null): boolean {
    return (
      offsetMinutes === null ||
      (Number.isInteger(offsetMinutes) &&
        Math.abs(offsetMinutes) <= MAX_TIMEZONE_OFFSET_MINUTES)
    );
  }

  private getTimezoneOffset(
    epochMilliseconds: number,
    timezone: string,
  ): number {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(new Date(epochMilliseconds));
    const values: Record<string, number> = {};
    for (const { type, value } of parts) {
      values[type] = Number(value);
    }

    const wallClockTimestamp = Date.UTC(
      values.year,
      values.month - 1,
      values.day,
      values.hour,
      values.minute,
      values.second,
    );
    const timestampAtSecondPrecision =
      Math.floor(epochMilliseconds / 1000) * 1000;

    return (
      (wallClockTimestamp - timestampAtSecondPrecision) /
      MILLISECONDS_PER_MINUTE
    );
  }

  private getZonedWallClock(
    epochMilliseconds: number,
    timezone: string,
  ): Dayjs {
    return dayjs
      .utc(epochMilliseconds)
      .add(this.getTimezoneOffset(epochMilliseconds, timezone), "minute");
  }

  private resolveZonedWallClock(
    wallClock: Dayjs,
    timezone: string,
    expectedOffsetMinutes: number | null = null,
  ): Dayjs | null {
    const wallClockTimestamp = wallClock.valueOf();
    const offsets = new Set(
      [-OFFSET_PROBE_RANGE, 0, OFFSET_PROBE_RANGE].map((probe) =>
        this.getTimezoneOffset(wallClockTimestamp + probe, timezone),
      ),
    );
    const matchingInstants = [...offsets]
      .map((offset) => wallClockTimestamp - offset * MILLISECONDS_PER_MINUTE)
      .filter(
        (instant) =>
          this.getZonedWallClock(instant, timezone).valueOf() ===
          wallClockTimestamp,
      )
      .filter(
        (instant) =>
          expectedOffsetMinutes === null ||
          this.getTimezoneOffset(instant, timezone) === expectedOffsetMinutes,
      );

    if (matchingInstants.length === 0) {
      return null;
    }

    // A repeated wall time has multiple valid instants; use the earlier one.
    return dayjs.utc(Math.min(...matchingInstants));
  }

  private hasUnrecognizedIanaTimezone(input: string): boolean {
    for (const match of input.matchAll(IANA_TIMEZONE_PATTERN)) {
      if (this.resolveTimezone(match[0]) === null) {
        return true;
      }
    }

    return false;
  }

  private findIanaTimezone(
    input: string,
  ): { timezone: string; token: string } | null {
    for (const match of input.matchAll(IANA_TIMEZONE_PATTERN)) {
      const timezone = this.resolveTimezone(match[0]);
      if (timezone !== null) {
        return { timezone, token: match[0] };
      }
    }

    return null;
  }

  private hasUnconsumedTimeOrTimezone(
    text: string,
    result: ParsedResult,
  ): boolean {
    const unconsumedText = `${text.slice(0, result.index)} ${text.slice(result.index + result.text.length)}`;

    return (
      UNCONSUMED_CLOCK_TIME_PATTERN.test(unconsumedText) ||
      UNCONSUMED_NUMERIC_TIMEZONE_PATTERN.test(unconsumedText) ||
      UNCONSUMED_TIMEZONE_ABBREVIATION_PATTERN.test(unconsumedText)
    );
  }

  private getTimeComponent(
    components: ParsedComponents,
    component: "hour" | "minute" | "second" | "millisecond",
  ): number | null {
    const hasImpliedTimeOfDay = [...components.tags()].some((tag) =>
      IMPLIED_TIME_OF_DAY_TAGS.has(tag),
    );

    return components.isCertain(component) || hasImpliedTimeOfDay
      ? components.get(component)
      : null;
  }

  private getCertainComponent(
    components: {
      get(
        component:
          | "year"
          | "month"
          | "day"
          | "hour"
          | "minute"
          | "second"
          | "millisecond",
      ): number | null;
      isCertain(
        component:
          | "year"
          | "month"
          | "day"
          | "hour"
          | "minute"
          | "second"
          | "millisecond",
      ): boolean;
    },
    component:
      "year" | "month" | "day" | "hour" | "minute" | "second" | "millisecond",
  ): number | null {
    return components.isCertain(component) ? components.get(component) : null;
  }

  private getResolvedDateComponent(
    components: ParsedComponents,
    component: "year" | "month" | "day",
  ): number | null {
    // Chrono marks weekday-resolved dates as implied; keep the date it resolved.
    return components.isCertain("weekday")
      ? components.get(component)
      : this.getCertainComponent(components, component);
  }

  private getCertainTimezoneOffset(components: {
    get(component: "timezoneOffset"): number | null;
    isCertain(component: "timezoneOffset"): boolean;
  }): number | null {
    return components.isCertain("timezoneOffset")
      ? components.get("timezoneOffset")
      : null;
  }

  private getDetectedOffsetLabel(text: string, offset: number): string {
    const timezoneLabel = text.match(OFFSET_LABEL_PATTERN)?.[0].trim();

    if (!timezoneLabel) {
      return this.formatUtcOffset(offset);
    }

    if (/^(?:UTC|GMT)[+-]/i.test(timezoneLabel)) {
      return timezoneLabel.toUpperCase();
    }

    if (/^[A-Z]{2,5}$/i.test(timezoneLabel)) {
      return `${timezoneLabel.toUpperCase()} (${this.formatUtcOffset(offset)})`;
    }

    return this.formatUtcOffset(offset);
  }

  private formatNumericOffset(offset: number, separator = ":"): string {
    const sign = offset < 0 ? "-" : "+";
    const absoluteOffset = Math.abs(offset);
    const hours = String(Math.floor(absoluteOffset / 60)).padStart(2, "0");
    const minutes = String(absoluteOffset % 60).padStart(2, "0");

    return `${sign}${hours}${separator}${minutes}`;
  }

  private formatUtcOffset(offset: number): string {
    return `UTC${this.formatNumericOffset(offset)}`;
  }
}

import type { Dayjs } from "dayjs";

export interface TimezoneOption {
  id: string;
  label: string;
}

export type DetectedTimezone =
  | { kind: "iana"; timezone: string }
  | { kind: "offset"; offsetMinutes: number; label: string };

export interface ParsedTime {
  instant: Dayjs;
  detectedTimezone: DetectedTimezone | null;
}

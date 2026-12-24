<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { HCard, HCardContent } from "@/libs/ui";
import {
  WorkdayExceptionTime,
  WorkdayExceptionType,
  type WorkdayException,
} from "../AttendanceEntities";
import { AttendanceRouteName } from "../AttendanceRouter";
import type {
  AttendanceEntry,
  WorkdayCalendarDayStatus,
} from "../AttendanceTypes";
import {
  useAttendanceFormService,
  useAttendancePresentationService,
} from "../AttendanceServiceContainer";
import { t } from "../locales";

const props = defineProps<{
  month: string;
  exceptions: WorkdayException[];
  entries: AttendanceEntry[];
  missedSuggestions: string[];
  allDataReady: boolean;
}>();
const display = useAttendancePresentationService();
const forms = useAttendanceFormService();
const weekdays = display.workdayCalendarWeekdays();
const monthLabel = computed(() =>
  display.workdayCalendarMonthLabel(props.month),
);
const weeks = computed(() =>
  display.workdayCalendarWeeks(
    props.month,
    props.exceptions,
    props.entries,
    props.missedSuggestions,
  ),
);
type CalendarDetail =
  | {
      key: string;
      date: string;
      type: "exception";
      exception: WorkdayException;
    }
  | {
      key: string;
      date: string;
      type: "entry";
      entry: AttendanceEntry;
    }
  | { key: string; date: string; type: "suggestion"; suggestionDate: string };
const details = computed<CalendarDetail[]>(() => {
  const rows: CalendarDetail[] = [];
  for (const week of weeks.value)
    for (const day of week) {
      if (!day) continue;
      rows.push(
        ...day.exceptions.map((exception) => ({
          key: exception.id,
          date: exception.date,
          type: "exception" as const,
          exception,
        })),
        ...day.entries.map((entry) => ({
          key: entry.id,
          date: entry.fact?.date ?? day.date,
          type: "entry" as const,
          entry,
        })),
        ...day.missedSuggestions.map((suggestionDate) => ({
          key: suggestionDate,
          date: suggestionDate,
          type: "suggestion" as const,
          suggestionDate,
        })),
      );
    }
  return rows.sort(
    (a, b) => a.date.localeCompare(b.date) || a.key.localeCompare(b.key),
  );
});

const dayClasses: Record<WorkdayCalendarDayStatus, string> = {
  past: "bg-surface-container-low text-on-surface-variant",
  today: "bg-primary-container text-on-primary-container",
  future: "bg-surface text-on-surface",
};

function statusLabel(status: WorkdayCalendarDayStatus): string {
  return status === "past"
    ? t("past")
    : status === "today"
      ? t("today")
      : t("future");
}

function typeLabel(exception: WorkdayException): string {
  return exception.type === WorkdayExceptionType.WORKDAY
    ? t("workday")
    : t("holiday");
}

function typeMark(exception: WorkdayException): string {
  return exception.type === WorkdayExceptionType.WORKDAY
    ? t("workdayCalendarWorkdayShort")
    : t("workdayCalendarHolidayShort");
}

function exceptionClasses(exception: WorkdayException): string {
  return exception.type === WorkdayExceptionType.WORKDAY
    ? "bg-success-container text-on-success-container"
    : "bg-tertiary-container text-on-tertiary-container";
}

function period(exception: WorkdayException): string {
  if (exception.time === WorkdayExceptionTime.FULL_DAY) return t("fullDay");
  return exception.time === WorkdayExceptionTime.MORNING
    ? t("morning")
    : t("afternoon");
}

function periodMark(exception: WorkdayException): string {
  if (exception.time === WorkdayExceptionTime.FULL_DAY)
    return t("workdayCalendarFullDayShort");
  return exception.time === WorkdayExceptionTime.MORNING
    ? t("workdayCalendarMorningShort")
    : t("workdayCalendarAfternoonShort");
}

function exceptionLabel(exception: WorkdayException): string {
  return `${typeLabel(exception)} · ${period(exception)} · ${exception.title}`;
}

function entryTypeLabel(entry: AttendanceEntry): string {
  switch (entry.entry_type) {
    case "time_off_entries":
      return t("time_off_entries");
    case "remote_work_entries":
      return t("remote_work_entries");
    case "work_time_entries":
      return t("work_time_entries");
    case "leave_work_entries":
      return t("leave_work_entries");
    case "miss_check_in_entries":
      return t("miss_check_in_entries");
    default:
      return t("detail");
  }
}

function entryMark(entry: AttendanceEntry): string {
  switch (entry.entry_type) {
    case "time_off_entries":
      return t("workdayCalendarTimeOffShort");
    case "remote_work_entries":
      return t("workdayCalendarRemoteWorkShort");
    case "work_time_entries":
      return t("workdayCalendarLateEarlyShort");
    case "leave_work_entries":
      return t("workdayCalendarTemporaryAbsenceShort");
    default:
      return t("workdayCalendarMissedCheckInShort");
  }
}

function entryClasses(entry: AttendanceEntry): string {
  switch (entry.entry_type) {
    case "time_off_entries":
      return "bg-secondary-container text-on-secondary-container";
    case "remote_work_entries":
      return "bg-tertiary-container text-on-tertiary-container";
    case "work_time_entries":
      return "bg-warning-container text-on-warning-container";
    case "leave_work_entries":
      return "bg-success-container text-on-success-container";
    default:
      return "bg-error-container text-on-error-container";
  }
}

function entryDetails(entry: AttendanceEntry): string {
  const fact = display.fact(entry);
  const details =
    entry.fact?.date && fact.startsWith(entry.fact.date)
      ? fact.slice(entry.fact.date.length).replace(/^ · /, "")
      : fact;
  return details
    ? `${entryTypeLabel(entry)} · ${details}`
    : entryTypeLabel(entry);
}

function entryLabel(entry: AttendanceEntry): string {
  return `${entry.fact?.date ? `${entry.fact.date} · ` : ""}${entryDetails(entry)}${entry.title ? ` · ${entry.title}` : ""}`;
}

function canPrefillSuggestion(date: string): boolean {
  const form = forms.empty();
  form.date = date;
  return forms.validate(form) === "";
}

function suggestionLabel(date: string): string {
  return `${t("missedCheckInSuggested")} · ${date}`;
}
</script>

<template>
  <HCard>
    <HCardContent class="flex flex-col gap-4 overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h2 class="text-title-large">{{ monthLabel }}</h2>
        <ul class="text-label-small flex flex-wrap gap-x-3 gap-y-2">
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="border-outline-variant bg-surface-container-low rounded-extra-small h-3 w-3 border"
            ></span
            >{{ t("past") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="bg-primary-container rounded-extra-small h-3 w-3"
            ></span
            >{{ t("today") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="border-outline-variant bg-surface rounded-extra-small h-3 w-3 border"
            ></span
            >{{ t("future") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="bg-tertiary-container rounded-extra-small h-3 w-3"
            ></span
            >{{ t("holiday") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="bg-success-container rounded-extra-small h-3 w-3"
            ></span
            >{{ t("workday") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="bg-secondary-container text-on-secondary-container rounded-extra-small px-1"
              >{{ t("workdayCalendarTimeOffShort") }}</span
            >{{ t("time_off_entries") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="bg-tertiary-container text-on-tertiary-container rounded-extra-small px-1"
              >{{ t("workdayCalendarRemoteWorkShort") }}</span
            >{{ t("remote_work_entries") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="bg-warning-container text-on-warning-container rounded-extra-small px-1"
              >{{ t("workdayCalendarLateEarlyShort") }}</span
            >{{ t("work_time_entries") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="bg-success-container text-on-success-container rounded-extra-small px-1"
              >{{ t("workdayCalendarTemporaryAbsenceShort") }}</span
            >{{ t("leave_work_entries") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="bg-error-container text-on-error-container rounded-extra-small px-1"
              >{{ t("workdayCalendarMissedCheckInShort") }}</span
            >{{ t("miss_check_in_entries") }}
          </li>
          <li class="flex items-center gap-1">
            <span
              aria-hidden="true"
              class="border-outline-variant bg-surface-container-high text-on-surface-variant rounded-extra-small border px-1"
              >{{ t("workdayCalendarMissedSuggestionShort") }}</span
            >{{ t("missedCheckInSuggested") }}
          </li>
        </ul>
      </div>

      <div class="overflow-x-auto">
        <table
          class="w-full table-fixed border-collapse"
          :aria-label="monthLabel"
        >
          <thead>
            <tr>
              <th
                v-for="weekday in weekdays"
                :key="weekday.label"
                scope="col"
                class="border-outline-variant bg-surface-container-low text-label-medium border p-1 text-center sm:p-2"
              >
                <abbr class="no-underline" :title="weekday.label">{{
                  weekday.short
                }}</abbr>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(week, weekIndex) in weeks" :key="weekIndex">
              <td
                v-for="(day, dayIndex) in week"
                :key="day?.date ?? dayIndex"
                class="border-outline-variant border p-0.5 align-top sm:p-1"
              >
                <div
                  v-if="day"
                  class="rounded-extra-small flex min-h-16 flex-col gap-1 p-1 sm:min-h-24 sm:p-2"
                  :class="dayClasses[day.status]"
                >
                  <div>
                    <time
                      :datetime="day.date"
                      :aria-current="
                        day.status === 'today' ? 'date' : undefined
                      "
                      class="text-label-large"
                      >{{ day.day }}</time
                    >
                    <span class="sr-only"
                      >{{ day.date }} · {{ statusLabel(day.status) }}</span
                    >
                  </div>
                  <ul v-if="day.exceptions.length" class="flex flex-col gap-1">
                    <li
                      v-for="exception in day.exceptions"
                      :key="exception.id"
                      class="rounded-extra-small text-label-small px-1 py-0.5"
                      :class="exceptionClasses(exception)"
                    >
                      <span aria-hidden="true"
                        >{{ typeMark(exception) }} ·
                        {{ periodMark(exception) }}</span
                      >
                      <span
                        aria-hidden="true"
                        class="mt-0.5 hidden truncate md:block"
                        :title="exception.title"
                        >{{ exception.title }}</span
                      >
                      <span class="sr-only">{{
                        exceptionLabel(exception)
                      }}</span>
                    </li>
                  </ul>
                  <ul
                    v-if="day.entries.length || day.missedSuggestions.length"
                    class="flex flex-col gap-1"
                  >
                    <li v-for="entry in day.entries" :key="entry.id">
                      <RouterLink
                        :to="{
                          name: AttendanceRouteName.DETAIL,
                          params: { id: entry.id },
                        }"
                        :aria-label="entryLabel(entry)"
                        :title="entryLabel(entry)"
                        class="rounded-extra-small text-label-small block truncate px-1 py-0.5"
                        :class="entryClasses(entry)"
                      >
                        <span aria-hidden="true">{{ entryMark(entry) }}</span>
                        <span
                          aria-hidden="true"
                          class="ml-1 hidden truncate md:inline"
                          >{{ entry.title }}</span
                        >
                      </RouterLink>
                    </li>
                    <li
                      v-for="suggestionDate in day.missedSuggestions"
                      :key="suggestionDate"
                    >
                      <RouterLink
                        v-if="canPrefillSuggestion(suggestionDate)"
                        :to="{
                          name: AttendanceRouteName.CREATE,
                          query: { date: suggestionDate },
                        }"
                        :aria-label="suggestionLabel(suggestionDate)"
                        class="border-outline-variant bg-surface-container-high text-on-surface-variant rounded-extra-small text-label-small block border px-1 py-0.5"
                      >
                        <span aria-hidden="true">{{
                          t("workdayCalendarMissedSuggestionShort")
                        }}</span>
                      </RouterLink>
                      <span
                        v-else
                        :title="suggestionLabel(suggestionDate)"
                        class="border-outline-variant bg-surface-container-high text-on-surface-variant rounded-extra-small text-label-small block border px-1 py-0.5"
                      >
                        <span aria-hidden="true">{{
                          t("workdayCalendarMissedSuggestionShort")
                        }}</span>
                        <span class="sr-only">{{
                          suggestionLabel(suggestionDate)
                        }}</span>
                      </span>
                    </li>
                  </ul>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <section
        class="flex flex-col gap-3"
        :aria-label="`${t('workdayCalendarDetails')}: ${monthLabel}`"
      >
        <h3 class="text-title-medium">{{ t("workdayCalendarDetails") }}</h3>
        <p v-if="!details.length && allDataReady">
          {{ t("workdayCalendarEmpty") }}
        </p>
        <ul v-else-if="details.length" class="grid gap-2 lg:grid-cols-2">
          <li
            v-for="detail in details"
            :key="`${detail.type}:${detail.key}`"
            class="border-outline-variant rounded-small flex items-start justify-between gap-3 border p-3"
          >
            <template v-if="detail.type === 'exception'">
              <div class="min-w-0">
                <time
                  class="text-label-medium"
                  :datetime="detail.exception.date"
                  >{{ detail.exception.date }}</time
                >
                <h4 class="text-title-small break-words">
                  {{ detail.exception.title }}
                </h4>
                <p class="text-body-small">
                  {{ typeLabel(detail.exception) }} ·
                  {{ period(detail.exception) }}
                </p>
              </div>
              <span
                aria-hidden="true"
                class="rounded-extra-small text-label-small px-2 py-1"
                :class="exceptionClasses(detail.exception)"
                >{{ typeMark(detail.exception) }} ·
                {{ periodMark(detail.exception) }}</span
              >
            </template>
            <RouterLink
              v-else-if="detail.type === 'entry'"
              :to="{
                name: AttendanceRouteName.DETAIL,
                params: { id: detail.entry.id },
              }"
              :aria-label="entryLabel(detail.entry)"
              class="min-w-0 flex-1"
            >
              <time class="text-label-medium" :datetime="detail.date">{{
                detail.date
              }}</time>
              <h4
                v-if="detail.entry.title"
                class="text-title-small break-words"
              >
                {{ detail.entry.title }}
              </h4>
              <p class="text-body-small">{{ entryDetails(detail.entry) }}</p>
            </RouterLink>
            <RouterLink
              v-else-if="canPrefillSuggestion(detail.date)"
              :to="{
                name: AttendanceRouteName.CREATE,
                query: { date: detail.date },
              }"
              :aria-label="suggestionLabel(detail.date)"
              class="min-w-0 flex-1"
            >
              <time class="text-label-medium" :datetime="detail.date">{{
                detail.date
              }}</time>
              <h4 class="text-title-small break-words">
                {{ t("missedCheckInSuggested") }}
              </h4>
            </RouterLink>
            <div v-else class="min-w-0">
              <time class="text-label-medium" :datetime="detail.date">{{
                detail.date
              }}</time>
              <h4 class="text-title-small break-words">
                {{ t("missedCheckInSuggested") }}
              </h4>
            </div>
          </li>
        </ul>
      </section>
    </HCardContent>
  </HCard>
</template>

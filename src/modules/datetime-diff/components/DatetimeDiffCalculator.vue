<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { HButton, HButtonToggle, HInput, HSelect } from "@/libs/ui";
import { useToastService } from "@/modules/master/MasterServiceContainer";
import { useTimezoneConversionService } from "@/modules/timezone/TimezoneServiceContainer";
import { t } from "../locales";
import {
  DatetimeDiffDirection,
  DatetimeDiffMode,
  type DatetimeDiffResult,
} from "../DatetimeDiffTypes";
import { useDatetimeDiffCalculationService } from "../DatetimeDiffServiceContainer";

type InputIssue = "invalid" | "dstGap";

const calculationService = useDatetimeDiffCalculationService();
const timezoneService = useTimezoneConversionService();
const toastService = useToastService();

const mode = ref(DatetimeDiffMode.DATE);
const startValue = ref("");
const endValue = ref("");
const startTimezone = ref(timezoneService.detectLocalTimezone());
const endTimezone = ref(timezoneService.detectLocalTimezone());

const timezoneOptions = computed(() => timezoneService.listTimezones());
const modeOptions = computed(() => [
  { value: DatetimeDiffMode.DATE, label: t("elements.date") },
  { value: DatetimeDiffMode.DATETIME, label: t("elements.datetime") },
]);
const startInstant = computed(() =>
  startValue.value
    ? calculationService.toInstant(
        startValue.value,
        startTimezone.value,
        mode.value,
      )
    : null,
);
const endInstant = computed(() =>
  endValue.value
    ? calculationService.toInstant(
        endValue.value,
        endTimezone.value,
        mode.value,
      )
    : null,
);

const getInputIssue = (value: string, timezone: string): InputIssue | null => {
  if (!value || calculationService.toInstant(value, timezone, mode.value)) {
    return null;
  }

  return calculationService.toInstant(value, "UTC", mode.value)
    ? "dstGap"
    : "invalid";
};

const startIssue = computed(() =>
  getInputIssue(startValue.value, startTimezone.value),
);
const endIssue = computed(() =>
  getInputIssue(endValue.value, endTimezone.value),
);
const inputError = (issue: InputIssue | null, field: string): string => {
  if (issue === "dstGap") {
    return t("messages.dstGap", { field });
  }
  if (issue === "invalid") {
    return t("messages.invalidValue", { field });
  }

  return "";
};
const startError = computed(() =>
  inputError(startIssue.value, t("elements.start")),
);
const endError = computed(() => inputError(endIssue.value, t("elements.end")));

const timezoneAwareResult = computed(() => {
  if (
    !startValue.value ||
    !endValue.value ||
    startIssue.value ||
    endIssue.value ||
    !startInstant.value ||
    !endInstant.value
  ) {
    return null;
  }

  return calculationService.calculate(
    startInstant.value,
    endInstant.value,
    startTimezone.value,
  );
});
const wallClockResult = computed(() =>
  calculationService.calculateWallClock(
    startValue.value,
    endValue.value,
    mode.value,
  ),
);

const directionText = (direction: DatetimeDiffDirection): string => {
  switch (direction) {
    case DatetimeDiffDirection.AFTER:
      return t("elements.directionAfter");
    case DatetimeDiffDirection.BEFORE:
      return t("elements.directionBefore");
    case DatetimeDiffDirection.SAME:
      return t("elements.directionSame");
  }
};

const breakdownRows = (result: DatetimeDiffResult) => [
  { label: t("elements.years"), value: result.breakdown.years },
  { label: t("elements.months"), value: result.breakdown.months },
  { label: t("elements.days"), value: result.breakdown.days },
  { label: t("elements.hours"), value: result.breakdown.hours },
  { label: t("elements.minutes"), value: result.breakdown.minutes },
  { label: t("elements.seconds"), value: result.breakdown.seconds },
];
const totalRows = (result: DatetimeDiffResult) => [
  { label: t("elements.weeks"), value: result.totals.weeks },
  { label: t("elements.days"), value: result.totals.days },
  { label: t("elements.hours"), value: result.totals.hours },
  { label: t("elements.minutes"), value: result.totals.minutes },
  { label: t("elements.seconds"), value: result.totals.seconds },
];
const formatResult = (label: string, result: DatetimeDiffResult): string =>
  `${label}: ${directionText(result.direction)}; ${t("elements.calendarBreakdown")}: ${breakdownRows(
    result,
  )
    .map(({ label: unit, value }) => `${unit}: ${value}`)
    .join(", ")}; ${t("elements.totals")}: ${totalRows(result)
    .map(({ label: unit, value }) => `${unit}: ${value}`)
    .join(", ")}`;

const copySummary = computed(() => {
  const summaries: string[] = [];
  if (timezoneAwareResult.value) {
    summaries.push(
      formatResult(
        t("elements.timezoneAwareResult"),
        timezoneAwareResult.value,
      ),
    );
  } else if (startIssue.value === "dstGap" || endIssue.value === "dstGap") {
    summaries.push(
      `${t("elements.timezoneAwareResult")}: ${t("messages.resultUnavailable")}`,
    );
  }

  if (wallClockResult.value) {
    summaries.push(
      formatResult(t("elements.wallClockResult"), wallClockResult.value),
    );
  }

  return summaries.join(" | ");
});

watch(mode, (nextMode) => {
  startValue.value = calculationService.convertValue(
    startValue.value,
    nextMode,
  );
  endValue.value = calculationService.convertValue(endValue.value, nextMode);
});

const copyResults = async (): Promise<void> => {
  if (!copySummary.value) {
    return;
  }

  try {
    await navigator.clipboard.writeText(copySummary.value);
    toastService.info(t("messages.copied"));
  } catch {
    toastService.error(t("messages.copyFailed"));
  }
};
</script>

<template>
  <div class="flex flex-col gap-4">
    <div class="flex flex-col gap-2 sm:flex-row sm:items-center">
      <span class="text-on-surface text-title-small">{{
        t("elements.mode")
      }}</span>
      <HButtonToggle v-model="mode" :options="modeOptions" />
    </div>

    <div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <section class="flex flex-col gap-3" :aria-label="t('elements.start')">
        <h2 class="text-on-surface text-title-medium">
          {{ t("elements.start") }}
        </h2>
        <HInput
          v-model="startValue"
          :type="mode === DatetimeDiffMode.DATE ? 'date' : 'datetime-local'"
          :step="mode === DatetimeDiffMode.DATETIME ? '1' : undefined"
          :label="
            mode === DatetimeDiffMode.DATE
              ? t('elements.startDate')
              : t('elements.startDateTime')
          "
        />
        <p v-if="startError" class="text-error text-body-medium" role="alert">
          {{ startError }}
        </p>
        <HSelect
          v-model="startTimezone"
          :options="timezoneOptions"
          value-by="id"
          text-by="label"
          :label="t('elements.startTimezone')"
          :searchable="true"
          class="w-full"
        />
      </section>

      <section class="flex flex-col gap-3" :aria-label="t('elements.end')">
        <h2 class="text-on-surface text-title-medium">
          {{ t("elements.end") }}
        </h2>
        <HInput
          v-model="endValue"
          :type="mode === DatetimeDiffMode.DATE ? 'date' : 'datetime-local'"
          :step="mode === DatetimeDiffMode.DATETIME ? '1' : undefined"
          :label="
            mode === DatetimeDiffMode.DATE
              ? t('elements.endDate')
              : t('elements.endDateTime')
          "
        />
        <p v-if="endError" class="text-error text-body-medium" role="alert">
          {{ endError }}
        </p>
        <HSelect
          v-model="endTimezone"
          :options="timezoneOptions"
          value-by="id"
          text-by="label"
          :label="t('elements.endTimezone')"
          :searchable="true"
          class="w-full"
        />
      </section>
    </div>

    <HButton
      variant="tonal"
      icon="content_copy"
      :aria-label="t('elements.copyResult')"
      :disabled="!copySummary"
      class="self-start"
      @click="copyResults"
    >
      {{ t("elements.copyResult") }}
    </HButton>

    <div
      v-if="timezoneAwareResult || wallClockResult"
      class="grid grid-cols-1 gap-3 sm:grid-cols-2"
      aria-live="polite"
    >
      <section
        v-if="timezoneAwareResult"
        class="border-outline-variant bg-surface-container-low text-on-surface rounded-medium border p-3"
        :aria-label="t('elements.timezoneAwareResult')"
      >
        <h2 class="text-on-surface text-title-medium">
          {{ t("elements.timezoneAwareResult") }}
        </h2>
        <p class="text-on-surface-variant text-body-medium mt-1">
          {{ directionText(timezoneAwareResult.direction) }}
        </p>
        <h3 class="text-on-surface text-title-small mt-3">
          {{ t("elements.calendarBreakdown") }}
        </h3>
        <div class="grid grid-cols-2 gap-x-3 gap-y-1">
          <p
            v-for="row in breakdownRows(timezoneAwareResult)"
            :key="row.label"
            class="text-body-medium"
          >
            <output>
              <span class="text-on-surface-variant">{{ row.label }}:</span>
              {{ row.value }}
            </output>
          </p>
        </div>
        <h3 class="text-on-surface text-title-small mt-3">
          {{ t("elements.totals") }}
        </h3>
        <div class="grid grid-cols-2 gap-x-3 gap-y-1">
          <p
            v-for="row in totalRows(timezoneAwareResult)"
            :key="row.label"
            class="text-body-medium"
          >
            <output>
              <span class="text-on-surface-variant">{{ row.label }}:</span>
              {{ row.value }}
            </output>
          </p>
        </div>
      </section>

      <section
        v-if="wallClockResult"
        class="border-outline-variant bg-surface-container-low text-on-surface rounded-medium border p-3"
        :aria-label="t('elements.wallClockResult')"
      >
        <h2 class="text-on-surface text-title-medium">
          {{ t("elements.wallClockResult") }}
        </h2>
        <p class="text-on-surface-variant text-body-medium mt-1">
          {{ directionText(wallClockResult.direction) }}
        </p>
        <h3 class="text-on-surface text-title-small mt-3">
          {{ t("elements.calendarBreakdown") }}
        </h3>
        <div class="grid grid-cols-2 gap-x-3 gap-y-1">
          <p
            v-for="row in breakdownRows(wallClockResult)"
            :key="row.label"
            class="text-body-medium"
          >
            <output>
              <span class="text-on-surface-variant">{{ row.label }}:</span>
              {{ row.value }}
            </output>
          </p>
        </div>
        <h3 class="text-on-surface text-title-small mt-3">
          {{ t("elements.totals") }}
        </h3>
        <div class="grid grid-cols-2 gap-x-3 gap-y-1">
          <p
            v-for="row in totalRows(wallClockResult)"
            :key="row.label"
            class="text-body-medium"
          >
            <output>
              <span class="text-on-surface-variant">{{ row.label }}:</span>
              {{ row.value }}
            </output>
          </p>
        </div>
      </section>
    </div>
  </div>
</template>

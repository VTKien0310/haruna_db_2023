<script setup lang="ts">
import { HCard, HCardContent, HCardTitle } from "@/libs/ui";
import type { PtoUsageForecast } from "../AttendanceEntities";
import { useAttendancePresentationService } from "../AttendanceServiceContainer";
import { t } from "../locales";

defineProps<{ forecast: PtoUsageForecast }>();
const display = useAttendancePresentationService();
</script>

<template>
  <HCard>
    <HCardTitle>{{ t("forecastSummaryTitle") }}</HCardTitle>
    <HCardContent class="flex flex-col gap-4">
      <div>
        <p class="text-label-large">{{ t("forecastYearEndBalance") }}</p>
        <p class="text-headline-small">
          {{ display.minutes(forecast.projected_year_end_balance) }}
        </p>
      </div>
      <dl class="grid gap-3 sm:grid-cols-2">
        <div>
          <dt class="text-label-large">{{ t("forecastRemainingBalance") }}</dt>
          <dd>{{ display.minutes(forecast.remaining_balance) }}</dd>
        </div>
        <div>
          <dt class="text-label-large">{{ t("forecastUsedToDate") }}</dt>
          <dd>{{ display.minutes(forecast.used) }}</dd>
        </div>
        <div>
          <dt class="text-label-large">{{ t("forecastTotalBudget") }}</dt>
          <dd>{{ display.minutes(forecast.total_budget) }}</dd>
        </div>
        <div>
          <dt class="text-label-large">
            {{ t("forecastAveragePerWorkday") }}
          </dt>
          <dd>
            {{
              display.usageRate(forecast.average_usage.per_workday, "nearest")
            }}
          </dd>
        </div>
        <div>
          <dt class="text-label-large">{{ t("forecastAveragePerWeek") }}</dt>
          <dd>
            {{ display.usageRate(forecast.average_usage.per_week, "nearest") }}
          </dd>
        </div>
        <div>
          <dt class="text-label-large">{{ t("forecastAveragePerMonth") }}</dt>
          <dd>
            {{ display.usageRate(forecast.average_usage.per_month, "nearest") }}
          </dd>
        </div>
      </dl>
      <p class="text-body-small text-on-surface-variant">
        {{ t("forecastAsOf") }} {{ forecast.as_of }} ·
        {{ t("forecastWorkdaysBasis") }} {{ forecast.elapsed_workdays }}
      </p>
      <p class="text-body-small text-on-surface-variant">
        {{ t("forecastBookedLeaveDeducted") }}
        {{ t("forecastAssumesCurrentPace") }}
      </p>
      <p
        v-if="
          forecast.projected_year_end_balance < 0 && forecast.recommended_usage
        "
        class="text-body-medium"
        role="status"
      >
        {{ t("forecastRecommendedUsage") }}
        {{ display.usageRate(forecast.recommended_usage.per_workday, "down") }}
      </p>
      <p
        v-if="forecast.remaining_balance < 0"
        class="text-body-medium text-error"
        role="alert"
      >
        {{ t("forecastNegativeBalance") }}
      </p>
    </HCardContent>
  </HCard>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useRouter } from "vue-router";
import {
  HButton,
  HCard,
  HCardContent,
  HCardTitle,
  HProgressBar,
} from "@/libs/ui";
import { AttendanceRouteName } from "../AttendanceRouter";
import {
  useAttendanceForecastService,
  useAttendancePresentationService,
} from "../AttendanceServiceContainer";
import { useAttendanceStore } from "../AttendanceStore";
import { t } from "../locales";

const store = useAttendanceStore();
const display = useAttendancePresentationService();
const service = useAttendanceForecastService();
const router = useRouter();
const forecast = computed(() => store.state.forecast);

function retry(): void {
  void service.loadForecast();
}
</script>

<template>
  <HCard class="w-full">
    <HCardTitle>{{ t("ptoForecast") }}</HCardTitle>
    <HCardContent class="flex flex-col items-start gap-3">
      <HProgressBar
        v-if="['idle', 'loading'].includes(store.state.forecastStatus)"
        indeterminate
        class="w-full"
      />
      <div
        v-else-if="store.state.forecastStatus === 'error'"
        class="flex flex-col items-start gap-3"
        role="alert"
      >
        <p>{{ t("loadFailed") }}</p>
        <HButton variant="outlined" @click="retry">{{ t("retry") }}</HButton>
      </div>
      <template v-else-if="store.state.forecastStatus === 'ready'">
        <p v-if="!forecast">{{ t("noBank") }}</p>
        <template v-else>
          <div>
            <p class="text-label-large">{{ t("forecastYearEndBalance") }}</p>
            <p class="text-headline-small">
              {{ display.minutes(forecast.projected_year_end_balance) }}
            </p>
          </div>
          <p role="status">
            {{
              forecast.on_track
                ? t("forecastOnTrack")
                : t("forecastRunningShort")
            }}
          </p>
        </template>
      </template>
      <HButton
        variant="text"
        @click="router.push({ name: AttendanceRouteName.FORECAST })"
      >
        {{ t("openForecast") }}
      </HButton>
    </HCardContent>
  </HCard>
</template>

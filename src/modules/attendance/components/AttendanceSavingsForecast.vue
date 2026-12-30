<script setup lang="ts">
import { computed, ref } from "vue";
import {
  HButton,
  HCard,
  HCardContent,
  HCardTitle,
  HForm,
  HInput,
  type HFormHandle,
  type HRule,
} from "@/libs/ui";
import type { PtoUsageForecast } from "../AttendanceEntities";
import {
  useAttendanceForecastService,
  useAttendanceFormService,
  useAttendancePresentationService,
} from "../AttendanceServiceContainer";
import { useAttendanceStore } from "../AttendanceStore";
import { t } from "../locales";

const props = defineProps<{ forecast: PtoUsageForecast }>();

const service = useAttendanceForecastService();
const forms = useAttendanceFormService();
const display = useAttendancePresentationService();
const store = useAttendanceStore();
const targetDays = ref("");
const formRef = ref<HFormHandle>();
const negativeBalance = computed(() => props.forecast.remaining_balance < 0);
const disabled = computed(
  () =>
    store.state.forecastStatus !== "ready" ||
    store.state.savingsStatus === "loading" ||
    negativeBalance.value,
);
const targetRules: HRule[] = [
  (value) =>
    forms.validatePtoTarget(
      value,
      store.state.forecast?.remaining_balance ?? 0,
    ) || true,
];

async function calculate(): Promise<void> {
  if (disabled.value || !formRef.value?.validate()) return;
  await service.calculateSavings(targetDays.value);
}
</script>

<template>
  <HCard>
    <HCardTitle>{{ t("forecastSavingsTitle") }}</HCardTitle>
    <HCardContent class="flex flex-col gap-4">
      <p class="text-body-small text-on-surface-variant">
        {{ t("forecastSavingsDescription") }}
      </p>
      <p
        v-if="store.state.forecastStatus === 'ready' && negativeBalance"
        role="status"
      >
        {{ t("forecastTargetDisabled") }}
      </p>
      <HForm
        ref="formRef"
        class="flex flex-col gap-4"
        @submit.prevent="calculate"
      >
        <HInput
          v-model="targetDays"
          type="number"
          min="0"
          step="0.5"
          :label="t('forecastTargetDays')"
          :rules="targetRules"
          :disabled="disabled"
          required
        />
        <HButton
          type="submit"
          :disabled="disabled"
          :loading="store.state.savingsStatus === 'loading'"
        >
          {{ t("forecastCalculate") }}
        </HButton>
      </HForm>
      <div
        v-if="store.state.savingsStatus === 'error'"
        class="flex flex-col items-start gap-3"
        role="alert"
      >
        <p>{{ t("forecastSavingsFailed") }}</p>
        <HButton variant="outlined" @click="calculate">{{
          t("retry")
        }}</HButton>
      </div>
      <section
        v-if="
          store.state.savingsStatus === 'ready' && store.state.savingsForecast
        "
        class="flex flex-col gap-3"
        aria-live="polite"
      >
        <h3 class="text-title-medium">{{ t("forecastSavingsResult") }}</h3>
        <p>
          {{ t("forecastTargetBalance") }}
          {{ display.minutes(store.state.savingsForecast.target_balance) }}
        </p>
        <div>
          <p class="text-label-large">{{ t("forecastMaximumPerWorkday") }}</p>
          <p class="text-headline-small">
            {{
              display.usageRate(
                store.state.savingsForecast.recommended_usage.per_workday,
                "down",
              )
            }}
          </p>
        </div>
        <dl class="grid gap-3 sm:grid-cols-2">
          <div>
            <dt class="text-label-large">{{ t("forecastMaximumPerWeek") }}</dt>
            <dd>
              {{
                display.usageRate(
                  store.state.savingsForecast.recommended_usage.per_week,
                  "down",
                )
              }}
            </dd>
          </div>
          <div>
            <dt class="text-label-large">{{ t("forecastMaximumPerMonth") }}</dt>
            <dd>
              {{
                display.usageRate(
                  store.state.savingsForecast.recommended_usage.per_month,
                  "down",
                )
              }}
            </dd>
          </div>
        </dl>
        <p
          :class="
            store.state.savingsForecast.target_reachable
              ? 'text-success'
              : 'text-error'
          "
          :role="
            store.state.savingsForecast.target_reachable ? 'status' : 'alert'
          "
        >
          {{
            store.state.savingsForecast.target_reachable
              ? store.state.savingsForecast.projected_year_end_balance >=
                store.state.savingsForecast.target_balance
                ? t("forecastPaceMeetsTarget")
                : t("forecastPaceBelowTarget")
              : t("forecastTargetOutOfReach")
          }}
        </p>
        <p v-if="!store.state.savingsForecast.target_reachable">
          {{ t("forecastUpdatedBalance") }}
          {{ display.minutes(store.state.savingsForecast.remaining_balance) }}
        </p>
      </section>
    </HCardContent>
  </HCard>
</template>

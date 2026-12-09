<script setup lang="ts">
import { computed, ref } from "vue";
import { HButton, HInput, HSelect } from "@/libs/ui";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";
import { useToastService } from "@/modules/master/MasterServiceContainer";
import { t } from "@/modules/utility/locales";
import { TimezoneOutputFormat } from "../UtilityEntities";
import { useUtilityTimezoneConversionService } from "../UtilityServiceContainer";

const conversionService = useUtilityTimezoneConversionService();
const localeStore = useLocaleStore();
const toastService = useToastService();

const input = ref("");
const sourceTimezone = ref(conversionService.detectLocalTimezone());
const destinationTimezone = ref(conversionService.detectLocalTimezone());
const outputFormat = ref(TimezoneOutputFormat.READABLE);

const timezoneOptions = computed(() => conversionService.listTimezones());
const outputFormatOptions = computed(() => [
  { id: TimezoneOutputFormat.READABLE, label: t("elements.formatReadable") },
  { id: TimezoneOutputFormat.ISO_8601, label: t("elements.formatIso8601") },
  { id: TimezoneOutputFormat.RFC_2822, label: t("elements.formatRfc2822") },
  { id: TimezoneOutputFormat.UNIX, label: t("elements.formatUnix") },
]);
const parsed = computed(() =>
  conversionService.parse(input.value, sourceTimezone.value),
);
const result = computed(() => {
  if (!parsed.value) {
    return "";
  }

  return conversionService.format(
    parsed.value.instant,
    destinationTimezone.value,
    outputFormat.value,
    localeStore.languageId,
  );
});
const parseError = computed(
  () => input.value.trim().length > 0 && !parsed.value,
);
const detectedTimezoneHint = computed(() => {
  const detectedTimezone = parsed.value?.detectedTimezone;
  if (!detectedTimezone) {
    return "";
  }

  const label =
    detectedTimezone.kind === "iana"
      ? (timezoneOptions.value.find(
          ({ id }) => id === detectedTimezone.timezone,
        )?.label ?? detectedTimezone.timezone)
      : detectedTimezone.label;

  return `${t("elements.detected")}: ${label}`;
});

const copyResult = async (): Promise<void> => {
  if (!result.value) {
    return;
  }

  try {
    await navigator.clipboard.writeText(result.value);
    toastService.info(t("messages.copied"));
  } catch {
    toastService.error(t("messages.copyFailed"));
  }
};
</script>

<template>
  <div class="mt-3 flex flex-col gap-3">
    <HInput
      v-model="input"
      :label="t('elements.timeInput')"
      :placeholder="t('elements.timeInputPlaceholder')"
    />

    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div class="flex flex-col gap-1">
        <HSelect
          v-model="sourceTimezone"
          :options="timezoneOptions"
          value-by="id"
          text-by="label"
          :label="t('elements.sourceTimezone')"
          :searchable="true"
          :disabled="Boolean(parsed?.detectedTimezone)"
          :aria-describedby="
            detectedTimezoneHint ? 'detected-timezone-hint' : undefined
          "
          class="w-full"
        />
        <p
          v-if="detectedTimezoneHint"
          id="detected-timezone-hint"
          class="text-on-surface-variant text-body-small"
          role="status"
        >
          {{ detectedTimezoneHint }}
        </p>
      </div>

      <HSelect
        v-model="destinationTimezone"
        :options="timezoneOptions"
        value-by="id"
        text-by="label"
        :label="t('elements.destinationTimezone')"
        :searchable="true"
        class="w-full"
      />
    </div>

    <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
      <HSelect
        v-model="outputFormat"
        :options="outputFormatOptions"
        value-by="id"
        text-by="label"
        :label="t('elements.outputFormat')"
        class="w-full sm:flex-1"
      />
      <HButton
        variant="tonal"
        icon="content_copy"
        :aria-label="t('elements.copyResult')"
        :disabled="!result"
        @click="copyResult"
      >
        {{ t("elements.copyResult") }}
      </HButton>
    </div>

    <p
      v-if="result"
      class="border-outline-variant bg-surface-container-low text-on-surface rounded-small border p-3"
      aria-live="polite"
    >
      <span class="text-on-surface-variant text-label-medium block">
        {{ t("elements.convertedTime") }}
      </span>
      <output class="text-body-large break-words">{{ result }}</output>
    </p>

    <p v-if="parseError" class="text-error text-body-medium" role="alert">
      {{ t("messages.couldNotParse") }}
    </p>
  </div>
</template>

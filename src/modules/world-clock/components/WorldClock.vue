<script setup lang="ts">
import { computed, ref } from "vue";
import type { Dayjs } from "dayjs";
import { HButton, HCard, HCardContent, HCardTitle, HSelect } from "@/libs/ui";
import { WORLD_CLOCK_MAX_TIMEZONES } from "@/modules/auth/AuthEntities";
import { useProfileService } from "@/modules/auth/AuthServiceContainer";
import { useAuthStore } from "@/modules/auth/stores/AuthStore";
import { useLocaleStore } from "@/modules/localization/stores/LocaleStore";
import { useTimezoneConversionService } from "@/modules/timezone/TimezoneServiceContainer";
import { t } from "@/modules/world-clock/locales";

const props = defineProps<{ now: Dayjs; isProfileLoading: boolean }>();

const authStore = useAuthStore();
const localeStore = useLocaleStore();
const profileService = useProfileService();
const conversionService = useTimezoneConversionService();

const isSaving = ref(false);
const selectedTimezone = ref("");

const timezoneOptions = computed(() => {
  const savedTimezones = new Set(timezones.value);
  return conversionService
    .listTimezones()
    .filter(({ id }) => !savedTimezones.has(id));
});
const timezones = computed(() =>
  [
    ...new Set(
      (authStore.profile?.world_clock_timezones ?? []).map((timezone) =>
        conversionService.toPreferredTimezoneId(timezone),
      ),
    ),
  ].filter((timezone) => conversionService.resolveTimezone(timezone) !== null),
);
const clockEntries = computed(() =>
  timezones.value.map((timezone) => ({
    timezone,
    ...conversionService.formatClock(
      props.now,
      conversionService.resolveTimezone(timezone) ?? timezone,
      localeStore.languageId,
    ),
  })),
);
const hasLoadedProfile = computed(() => authStore.profile !== null);
const isEditingDisabled = computed(
  () => props.isProfileLoading || !hasLoadedProfile.value || isSaving.value,
);
const isAddDisabled = computed(
  () =>
    isEditingDisabled.value ||
    timezones.value.length >= WORLD_CLOCK_MAX_TIMEZONES,
);
const hasReachedLimit = computed(
  () => timezones.value.length >= WORLD_CLOCK_MAX_TIMEZONES,
);

const saveTimezones = async (nextTimezones: string[]): Promise<void> => {
  if (
    isEditingDisabled.value ||
    !conversionService.isValidWorldClockList(nextTimezones)
  ) {
    selectedTimezone.value = "";
    return;
  }

  isSaving.value = true;
  try {
    await profileService.updateWorldClockTimezones(nextTimezones);
  } finally {
    selectedTimezone.value = "";
    isSaving.value = false;
  }
};

const addTimezone = async (timezone: string): Promise<void> => {
  if (!timezone) {
    return;
  }

  await saveTimezones([...timezones.value, timezone]);
};

const removeTimezone = async (timezone: string): Promise<void> => {
  await saveTimezones(timezones.value.filter((saved) => saved !== timezone));
};
</script>

<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-col gap-1">
      <HSelect
        v-model="selectedTimezone"
        :options="timezoneOptions"
        value-by="id"
        text-by="label"
        :label="t('elements.addTimezone')"
        :searchable="true"
        :disabled="isAddDisabled"
        :aria-describedby="
          hasReachedLimit ? 'world-clock-limit-hint' : undefined
        "
        @update:model-value="addTimezone"
      />
      <p
        v-if="props.isProfileLoading"
        class="text-on-surface-variant text-body-small"
        role="status"
      >
        {{ t("messages.loadingWorldClock") }}
      </p>
      <p
        v-if="hasReachedLimit"
        id="world-clock-limit-hint"
        class="text-on-surface-variant text-body-small"
        role="status"
      >
        {{ t("messages.worldClockLimit") }}
      </p>
    </div>

    <p
      v-if="
        hasLoadedProfile && !props.isProfileLoading && clockEntries.length === 0
      "
      class="border-outline-variant bg-surface-container-low text-on-surface-variant rounded-small border p-4 text-center"
      role="status"
    >
      {{ t("messages.emptyWorldClock") }}
    </p>

    <div
      v-if="clockEntries.length > 0"
      class="grid grid-cols-1 gap-3 sm:grid-cols-2"
    >
      <HCard v-for="entry in clockEntries" :key="entry.timezone">
        <HCardTitle class="flex items-center justify-between gap-2">
          <span class="break-all">{{ entry.timezone }}</span>
          <HButton
            variant="text"
            color="error"
            icon="close"
            :aria-label="`${t('elements.removeTimezone')} ${entry.timezone}`"
            :disabled="isEditingDisabled"
            @click="removeTimezone(entry.timezone)"
          />
        </HCardTitle>
        <HCardContent class="flex flex-col gap-1">
          <time
            class="text-on-surface text-title-medium"
            :datetime="props.now.toISOString()"
          >
            {{ entry.time }}
          </time>
          <span class="text-on-surface-variant text-body-medium">{{
            entry.date
          }}</span>
          <span class="text-on-surface-variant text-body-small">{{
            entry.offset
          }}</span>
        </HCardContent>
      </HCard>
    </div>
  </div>
</template>

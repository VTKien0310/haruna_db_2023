<script setup lang="ts">
import { IonPage, onIonViewDidEnter, onIonViewWillLeave } from "@ionic/vue";
import dayjs from "dayjs";
import { onBeforeUnmount, ref } from "vue";
import { useProfileService } from "@/modules/auth/AuthServiceContainer";
import { useAuthStore } from "@/modules/auth/stores/AuthStore";
import { t } from "@/modules/timezone/locales";
import { WORLD_CLOCK_REFRESH_INTERVAL_MS } from "../TimezoneEntities";
import TimezoneConverter from "../components/TimezoneConverter.vue";
import WorldClock from "../components/WorldClock.vue";

const authStore = useAuthStore();
const profileService = useProfileService();
const now = ref(dayjs());
const isProfileLoading = ref(false);
let clockInterval: ReturnType<typeof setInterval> | undefined;
let isPageVisible = false;

const startClock = (): void => {
  if (clockInterval !== undefined) {
    clearInterval(clockInterval);
  }

  now.value = dayjs();
  clockInterval = setInterval(() => {
    now.value = dayjs();
  }, WORLD_CLOCK_REFRESH_INTERVAL_MS);
};

const stopClock = (): void => {
  isPageVisible = false;
  if (clockInterval !== undefined) {
    clearInterval(clockInterval);
    clockInterval = undefined;
  }
};

onIonViewDidEnter(async () => {
  isPageVisible = true;
  if (!authStore.profile) {
    isProfileLoading.value = true;
    try {
      await profileService.refreshCurrentUserProfile();
    } finally {
      isProfileLoading.value = false;
    }
  }
  if (isPageVisible) {
    startClock();
  }
});
onIonViewWillLeave(stopClock);
onBeforeUnmount(stopClock);
</script>

<template>
  <ion-page>
    <div class="bg-surface h-full overflow-y-auto">
      <main class="mx-auto flex w-full max-w-6xl flex-col px-3 pt-3 pb-6">
        <h1 class="text-on-surface text-headline-small">
          {{ t("elements.pageTitle") }}
        </h1>

        <div class="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
          <section
            aria-labelledby="timezone-converter-title"
            class="flex flex-col gap-3"
          >
            <h2
              id="timezone-converter-title"
              class="text-on-surface text-title-medium"
            >
              {{ t("elements.converterTitle") }}
            </h2>
            <TimezoneConverter />
          </section>
          <section
            aria-labelledby="timezone-world-clock-title"
            class="flex flex-col gap-3"
          >
            <h2
              id="timezone-world-clock-title"
              class="text-on-surface text-title-medium"
            >
              {{ t("elements.worldClockTitle") }}
            </h2>
            <WorldClock :now="now" :is-profile-loading="isProfileLoading" />
          </section>
        </div>
      </main>
    </div>
  </ion-page>
</template>

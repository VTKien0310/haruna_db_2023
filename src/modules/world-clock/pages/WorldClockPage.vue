<script setup lang="ts">
import { IonPage, onIonViewDidEnter, onIonViewWillLeave } from "@ionic/vue";
import dayjs from "dayjs";
import { onBeforeUnmount, ref } from "vue";
import { useProfileService } from "@/modules/auth/AuthServiceContainer";
import { useAuthStore } from "@/modules/auth/stores/AuthStore";
import { t } from "@/modules/world-clock/locales";
import WorldClock from "../components/WorldClock.vue";

const WORLD_CLOCK_REFRESH_INTERVAL_MS = 1000;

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
      <main class="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 pt-3 pb-6">
        <h1 class="text-on-surface text-headline-small">
          {{ t("elements.pageTitle") }}
        </h1>

        <WorldClock :now="now" :is-profile-loading="isProfileLoading" />
      </main>
    </div>
  </ion-page>
</template>

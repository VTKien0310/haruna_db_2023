<script setup lang="ts">
import { IonPage } from "@ionic/vue";
import { t } from "@/modules/timezone/locales";
import TimezoneConverter from "../components/TimezoneConverter.vue";
</script>

<template>
  <ion-page>
    <div class="bg-surface h-full overflow-y-auto">
      <main class="mx-auto flex w-full max-w-6xl flex-col gap-4 px-3 pt-3 pb-6">
        <h1 class="text-on-surface text-headline-small">
          {{ t("elements.pageTitle") }}
        </h1>

        <TimezoneConverter />
      </main>
    </div>
  </ion-page>
</template>

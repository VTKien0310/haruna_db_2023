<script setup lang="ts">
import { watch } from "vue";
import { IonPage, onIonViewDidEnter } from "@ionic/vue";
import { HButton, HProgressBar } from "@/libs/ui";
import { useAttendanceForecastService } from "../AttendanceServiceContainer";
import { useAttendanceStore } from "../AttendanceStore";
import AttendanceSavingsForecast from "../components/AttendanceSavingsForecast.vue";
import AttendanceForecastSummary from "../components/AttendanceForecastSummary.vue";
import { t } from "../locales";

const service = useAttendanceForecastService();
const store = useAttendanceStore();

function load(): void {
  void service.loadForecast();
}

function retry(): void {
  const { forecast, savingsForecast } = store.state;
  if (forecast && savingsForecast?.target_reachable === 0) {
    void service.loadForecast(savingsForecast);
    return;
  }
  load();
}

onIonViewDidEnter(load);
watch(() => store.state.owner, load);
</script>

<template>
  <IonPage>
    <main
      class="mx-auto flex h-full w-full max-w-5xl flex-col gap-4 overflow-y-auto p-4"
    >
      <h1 class="text-headline-medium">{{ t("ptoForecast") }}</h1>
      <HProgressBar
        v-if="['idle', 'loading'].includes(store.state.forecastStatus)"
        indeterminate
      />
      <div
        v-else-if="store.state.forecastStatus === 'error'"
        class="flex flex-col items-start gap-3"
        role="alert"
      >
        <p>{{ t("loadFailed") }}</p>
        <HButton @click="retry">{{ t("retry") }}</HButton>
      </div>
      <template v-else>
        <AttendanceForecastSummary
          v-if="store.state.forecast"
          :forecast="store.state.forecast"
        />
        <p v-else>{{ t("noBank") }}</p>
      </template>
      <AttendanceSavingsForecast
        v-if="
          store.state.forecast &&
          (store.state.forecastStatus === 'ready' ||
            store.state.savingsForecast?.target_reachable === 0)
        "
        :forecast="store.state.forecast"
      />
    </main>
  </IonPage>
</template>

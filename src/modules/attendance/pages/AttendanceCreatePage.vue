<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { IonPage, onIonViewDidEnter } from "@ionic/vue";
import { useRoute, useRouter } from "vue-router";
import AttendanceEntryForm from "../components/AttendanceEntryForm.vue";
import {
  useAttendanceFormService,
  useAttendanceService,
} from "../AttendanceServiceContainer";
import { useAttendanceStore } from "../AttendanceStore";
import { AttendanceRouteName } from "../AttendanceRouter";
import { t } from "../locales";
const service = useAttendanceService(),
  forms = useAttendanceFormService(),
  store = useAttendanceStore(),
  route = useRoute(),
  router = useRouter();
const initialDate = ref<string>();
const prefilledVisit = ref(0);
const formKey = computed(() =>
  initialDate.value
    ? `${store.state.epoch}:${prefilledVisit.value}`
    : store.state.epoch,
);
function load() {
  const date = route.query.date;
  if (typeof date === "string") {
    const form = forms.empty();
    form.date = date;
    initialDate.value = forms.validate(form) ? undefined : date;
    if (initialDate.value) prefilledVisit.value++;
  } else initialDate.value = undefined;
  void service.loadMissed();
}
onIonViewDidEnter(load);
watch(() => store.state.owner, load);
</script>
<template>
  <IonPage
    ><main
      class="mx-auto flex h-full w-full max-w-3xl flex-col gap-4 overflow-y-auto p-4"
    >
      <h1 class="text-headline-medium">{{ t("create") }}</h1>
      <AttendanceEntryForm
        :key="formKey"
        :initial-date="initialDate"
        @saved="router.push({ name: AttendanceRouteName.ENTRIES })"
      /></main
  ></IonPage>
</template>

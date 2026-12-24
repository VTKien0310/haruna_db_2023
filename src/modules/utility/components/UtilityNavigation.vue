<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import {
  HIcon,
  HSidebarItem,
  HSidebarItemContent,
  HSidebarItemTitle,
} from "@/libs/ui";
import { DatetimeDiffRouteName } from "@/modules/datetime-diff/DatetimeDiffRouter";
import { t as datetimeDiffT } from "@/modules/datetime-diff/locales";
import { TimezoneRouteName } from "@/modules/timezone/TimezoneRouter";
import { t as timezoneT } from "@/modules/timezone/locales";
import { WorldClockRouteName } from "@/modules/world-clock/WorldClockRouter";
import { t as worldClockT } from "@/modules/world-clock/locales";
import { t } from "../locales";

const emit = defineEmits<{ navigate: [] }>();
const route = useRoute();
const router = useRouter();

const active = computed(() => String(route.name).startsWith("utility."));
const expanded = ref(active.value);

watch(
  () => route.fullPath,
  () => {
    if (active.value) {
      expanded.value = true;
    }
  },
);

const links = computed(() => [
  {
    name: DatetimeDiffRouteName.DATETIME_DIFF,
    label: datetimeDiffT("elements.datetimeDiff"),
  },
  { name: TimezoneRouteName.TIMEZONE, label: timezoneT("elements.timezone") },
  {
    name: WorldClockRouteName.WORLD_CLOCK,
    label: worldClockT("elements.worldClock"),
  },
]);
</script>

<template>
  <div>
    <HSidebarItem
      :aria-expanded="expanded"
      aria-controls="utility-navigation"
      @click="expanded = !expanded"
    >
      <HSidebarItemContent>
        <HIcon name="build" />
        <HSidebarItemTitle>{{ t("elements.utilities") }}</HSidebarItemTitle>
        <HIcon :name="expanded ? 'expand_less' : 'expand_more'" />
      </HSidebarItemContent>
    </HSidebarItem>

    <div
      v-if="expanded"
      id="utility-navigation"
      class="ml-4 flex flex-col gap-1"
    >
      <HSidebarItem
        v-for="link in links"
        :key="link.name"
        :active="route.name === link.name"
        @click="
          router.push({ name: link.name });
          emit('navigate');
        "
      >
        <HSidebarItemContent>
          <HSidebarItemTitle>{{ link.label }}</HSidebarItemTitle>
        </HSidebarItemContent>
      </HSidebarItem>
    </div>
  </div>
</template>

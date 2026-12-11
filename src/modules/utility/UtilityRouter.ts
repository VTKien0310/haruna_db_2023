import type { RouteRecordRaw } from "vue-router";
import timezoneRouter from "@/modules/timezone/TimezoneRouter";
import worldClockRouter from "@/modules/world-clock/WorldClockRouter";

const utilityRouter: RouteRecordRaw[] = [
  ...timezoneRouter,
  ...worldClockRouter,
];

export default utilityRouter;

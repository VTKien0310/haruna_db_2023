import type { RouteRecordRaw } from "vue-router";
import datetimeDiffRouter from "@/modules/datetime-diff/DatetimeDiffRouter";
import timezoneRouter from "@/modules/timezone/TimezoneRouter";
import worldClockRouter from "@/modules/world-clock/WorldClockRouter";

const utilityRouter: RouteRecordRaw[] = [
  ...datetimeDiffRouter,
  ...timezoneRouter,
  ...worldClockRouter,
];

export default utilityRouter;

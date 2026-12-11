import type { RouteRecordRaw } from "vue-router";
import timezoneRouter from "@/modules/timezone/TimezoneRouter";

const utilityRouter: RouteRecordRaw[] = [...timezoneRouter];

export default utilityRouter;

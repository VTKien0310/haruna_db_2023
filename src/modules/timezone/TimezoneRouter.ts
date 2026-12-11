import type { RouteRecordRaw } from "vue-router";

export enum TimezoneRouteName {
  TIMEZONE = "utility.timezone",
}

const timezoneRouter: RouteRecordRaw[] = [
  {
    path: "/utility/timezone",
    name: TimezoneRouteName.TIMEZONE,
    component: () => import("./pages/TimezonePage.vue"),
  },
];

export default timezoneRouter;

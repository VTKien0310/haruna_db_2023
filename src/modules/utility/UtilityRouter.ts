import type { RouteRecordRaw } from "vue-router";

export enum UtilityRouteName {
  TIMEZONE = "utility.timezone",
}

const utilityRouter: RouteRecordRaw[] = [
  {
    path: "/utility/timezone",
    name: UtilityRouteName.TIMEZONE,
    component: () => import("@/modules/utility/pages/UtilityTimezonePage.vue"),
  },
];

export default utilityRouter;

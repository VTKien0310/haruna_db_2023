import type { RouteRecordRaw } from "vue-router";

export enum DatetimeDiffRouteName {
  DATETIME_DIFF = "utility.datetime-diff",
}

const datetimeDiffRouter: RouteRecordRaw[] = [
  {
    path: "/utility/datetime-diff",
    name: DatetimeDiffRouteName.DATETIME_DIFF,
    component: () => import("./pages/DatetimeDiffPage.vue"),
  },
];

export default datetimeDiffRouter;

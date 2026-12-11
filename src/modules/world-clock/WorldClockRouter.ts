import type { RouteRecordRaw } from "vue-router";

export enum WorldClockRouteName {
  WORLD_CLOCK = "utility.world-clock",
}

const worldClockRouter: RouteRecordRaw[] = [
  {
    path: "/utility/world-clock",
    name: WorldClockRouteName.WORLD_CLOCK,
    component: () => import("./pages/WorldClockPage.vue"),
  },
];

export default worldClockRouter;

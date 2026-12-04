import "./main.css";

import { IonicVue } from "@ionic/vue";
import { createApp } from "vue";
import { createPinia } from "pinia";

import App from "./App.vue";
import router from "./router";
import { createHarunaUI } from "@/libs/ui";
import { ThemeService } from "@/modules/master/services/ThemeService";
import { LocaleService } from "@/modules/localization/services/LocaleService";

import dayjs from "dayjs";
import utc from "dayjs/plugin/utc";

// load utc plugin for dayjs
dayjs.extend(utc);

const app = createApp(App)
  .use(createPinia())
  .use(IonicVue)
  .use(router)
  .use(createHarunaUI());

const serviceStorage = () => window.localStorage;

new ThemeService(document, serviceStorage).initialize();
new LocaleService(document, serviceStorage).initialize();

router.isReady().then((): void => {
  app.mount("#app");
});

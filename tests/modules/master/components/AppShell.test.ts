import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import App from "@/App.vue";
import router from "@/router";
import { appMountOptions, SlotStub } from "../../../support/mountApp";
import { t } from "@/modules/master/locales";
import { t as attendanceT } from "@/modules/attendance/locales";
import { t as utilityT } from "@/modules/utility/locales";
import { t as timezoneT } from "@/modules/timezone/locales";
import { t as worldClockT } from "@/modules/world-clock/locales";

vi.mock("@/router", async () => {
  const { createMemoryHistory, createRouter } = await import("vue-router");
  const { defineComponent } = await import("vue");
  const component = defineComponent({ template: "<div>Page</div>" });
  return {
    default: createRouter({
      history: createMemoryHistory(),
      routes: [
        { path: "/", name: "master", component },
        { path: "/gallery", name: "gallery.list", component },
        { path: "/translation", name: "translation", component },
        {
          path: "/utility/timezone",
          name: "utility.timezone",
          component,
        },
        {
          path: "/utility/world-clock",
          name: "utility.world-clock",
          component,
        },
        {
          path: "/webpage-bookmark/:id",
          name: "webpage-bookmark.root",
          component,
        },
        { path: "/auth", name: "auth.profile", component },
        { path: "/auth/login", name: "auth.login", component },
        {
          path: "/auth/forgot-password",
          name: "auth.forgot-password",
          component,
        },
        {
          path: "/auth/reset-password",
          name: "auth.reset-password",
          component,
        },
      ],
    }),
  };
});
// Bootstrap side effects are outside this UI regression; backend guards stay active.
vi.mock("@/modules/auth/AuthServiceContainer", () => ({
  useAuthenticationService: () => ({ registerOnAuthStateChange: vi.fn() }),
}));
vi.mock("@/modules/master/MasterServiceContainer", () => ({
  usePwaUpdateService: () => ({
    startWatching: vi.fn(),
    stopWatching: vi.fn(),
  }),
}));

async function mountShell() {
  await router.push("/gallery");
  const options = appMountOptions();
  const wrapper = mount(App, {
    ...options,
    global: {
      ...options.global,
      plugins: [...options.global.plugins, router],
      stubs: {
        ...options.global.stubs,
        IonApp: SlotStub,
        IonRouterOutlet: SlotStub,
      },
    },
  });
  await flushPromises();
  return wrapper;
}

describe("App shell", () => {
  it("navigates home from the branding and safely handles repeated activation", async () => {
    const wrapper = await mountShell();
    try {
      const branding = wrapper.get(
        `button[aria-label="${t("elements.goToHomeLabel")}"]`,
      );
      expect(branding.attributes("type")).toBe("button");
      expect(branding.text()).toBe("Haruna");
      expect(branding.get("img").attributes("alt")).toBe("");

      await branding.get("img").trigger("click");
      await flushPromises();
      expect(router.currentRoute.value.name).toBe("master");
      expect(router.currentRoute.value.path).toBe("/");

      await branding.get("span.text-title-large").trigger("click");
      await flushPromises();
      expect(router.currentRoute.value.name).toBe("master");
      expect(
        wrapper
          .get(`[aria-label="${t("elements.openNavigationLabel")}"]`)
          .attributes("aria-expanded"),
      ).toBe("false");
    } finally {
      wrapper.unmount();
    }
  });

  it("exposes menu state, active navigation and closes after a destination is selected", async () => {
    const wrapper = await mountShell();
    const menu = wrapper.get(
      `[aria-label="${t("elements.openNavigationLabel")}"]`,
    );
    expect(menu.attributes("aria-expanded")).toBe("false");
    expect(menu.attributes("aria-controls")).toBe("app-navigation");
    await menu.trigger("click");
    await flushPromises();
    expect(menu.attributes("aria-expanded")).toBe("true");
    expect(wrapper.get("header").attributes()).toHaveProperty("inert");
    const nav = document.querySelector('nav[aria-label="Main navigation"]')!;
    expect(
      Array.from(
        nav.querySelectorAll<HTMLSpanElement>("button span.text-label-large"),
      ).map((el) => el.textContent?.trim()),
    ).toEqual([
      t("elements.navHome"),
      attendanceT("attendance"),
      t("elements.navTranslation"),
      t("elements.navGallery"),
      t("elements.navBookmarks"),
      utilityT("elements.utilities"),
      t("elements.navProfile"),
    ]);
    expect(nav.querySelector('[aria-current="page"]')?.textContent).toContain(
      t("elements.navGallery"),
    );
    const home = Array.from(
      nav.querySelectorAll<HTMLButtonElement>("button"),
    ).find((button) => button.textContent?.includes(t("elements.navHome")))!;
    home.click();
    await flushPromises();
    expect(router.currentRoute.value.name).toBe("master");
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(menu.attributes("aria-expanded")).toBe("false");
    expect(wrapper.get("header").attributes()).not.toHaveProperty("inert");
  });

  it("expands Utilities and navigates to Timezone", async () => {
    const wrapper = await mountShell();
    try {
      await wrapper
        .get(`[aria-label="${t("elements.openNavigationLabel")}"]`)
        .trigger("click");
      await flushPromises();

      const nav = document.querySelector('nav[aria-label="Main navigation"]')!;
      const utilities = nav.querySelector(
        '[aria-controls="utility-navigation"]',
      )!;
      expect(utilities.getAttribute("aria-expanded")).toBe("false");

      utilities.dispatchEvent(new MouseEvent("click", { bubbles: true }));
      await flushPromises();
      expect(utilities.getAttribute("aria-expanded")).toBe("true");

      const utilityLinks = Array.from(
        nav.querySelectorAll<HTMLButtonElement>("#utility-navigation button"),
      );
      expect(utilityLinks.map((link) => link.textContent?.trim())).toEqual([
        timezoneT("elements.timezone"),
        worldClockT("elements.worldClock"),
      ]);
      utilityLinks[0].click();
      await flushPromises();

      expect(router.currentRoute.value.name).toBe("utility.timezone");
      expect(
        wrapper
          .get(`[aria-label="${t("elements.openNavigationLabel")}"]`)
          .attributes("aria-expanded"),
      ).toBe("false");
    } finally {
      wrapper.unmount();
    }
  });

  it.each(["utility.timezone", "utility.world-clock"])(
    "auto-expands Utilities when the current route is %s",
    async (routeName) => {
      const wrapper = await mountShell();
      try {
        await router.push({ name: routeName });
        await flushPromises();

        await wrapper
          .get(`[aria-label="${t("elements.openNavigationLabel")}"]`)
          .trigger("click");
        await flushPromises();

        const nav = document.querySelector(
          'nav[aria-label="Main navigation"]',
        )!;
        const utilities = nav.querySelector(
          '[aria-controls="utility-navigation"]',
        )!;
        expect(utilities.getAttribute("aria-expanded")).toBe("true");
      } finally {
        wrapper.unmount();
      }
    },
  );
  it.each(["/auth/login", "/auth/forgot-password", "/auth/reset-password"])(
    "closes on external navigation and hides the header on %s",
    async (path) => {
      const wrapper = await mountShell();
      try {
        await wrapper
          .get(`[aria-label="${t("elements.openNavigationLabel")}"]`)
          .trigger("click");
        await flushPromises();
        await router.push(path);
        await flushPromises();
        expect(wrapper.find("header").exists()).toBe(false);
        expect(document.querySelector('[role="dialog"]')).toBeNull();
        expect(document.body.style.overflow).not.toBe("hidden");
      } finally {
        wrapper.unmount();
      }
    },
  );
});

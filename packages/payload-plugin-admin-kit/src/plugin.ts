import {
  createGuardedPlugin,
  type Guard,
  type GuardedPluginOptions,
} from "@focus-reactive/payload-plugin-guard";
import type { Config, Plugin } from "payload";

import { applyBranding, replacedGraphics } from "./branding/config";
import { type AdminKitCapability, capabilitiesOf, SYSTEM_KEY } from "./capabilities";
import { DASHBOARD_SETTINGS_ROUTE, PLUGIN, SEARCH_ROUTE, SIDEBAR_ROUTE } from "./constants";
import { applyDashboard } from "./dashboard/config";
import { PRESETS } from "./data";
import { applyLists } from "./list/config";
import { assertSavedViews } from "./saved-view";
import { parseSearchQuery, searchHandler } from "./search/endpoint";
import { parseIntent, readSettings, writeSettings } from "./settings/endpoint";
import { applySidebar, replacedNav } from "./sidebar/config";
import { parsePersonalIntent, personalizeSidebar } from "./sidebar/endpoint";
import { applyTopBar } from "./topbar/config";
import { withTranslations } from "./translations";
import type { AdminKitOptions } from "./types";
import { applyViews } from "./views/config";
import { devWarnings } from "./warnings";

const checkSavedViews = (config: Config, options: AdminKitOptions): Config => {
  assertSavedViews(config, options);
  return config;
};

const STEPS = [
  checkSavedViews,
  applySidebar,
  applyViews,
  applyTopBar,
  applyLists,
  applyDashboard,
  applyBranding,
];

const registerEndpoints = (guard: Guard<AdminKitCapability>, options: AdminKitOptions) => {
  if (options.search) {
    guard.endpoint({
      kind: "panel",
      capability: "search",
      method: "get",
      path: SEARCH_ROUTE,
      input: parseSearchQuery,
      handler: searchHandler(options),
    });
  }
  if (options.sidebar) {
    guard.endpoint({
      kind: "panel",
      capability: "personalizeSidebar",
      method: "post",
      path: SIDEBAR_ROUTE,
      input: parsePersonalIntent,
      handler: personalizeSidebar(options),
    });
  }
  const { dashboard } = options;
  if (dashboard) {
    guard.endpoint({
      kind: "panel",
      capability: "customizeDashboard",
      method: "get",
      path: DASHBOARD_SETTINGS_ROUTE,
      handler: readSettings({ ...options, dashboard }),
    });
    guard.endpoint({
      kind: "panel",
      capability: "customizeDashboard",
      method: "post",
      path: DASHBOARD_SETTINGS_ROUTE,
      input: parseIntent,
      handler: writeSettings({ ...options, dashboard }),
    });
  }
};

const guardedKit = (views: AdminKitOptions["views"]) =>
  createGuardedPlugin<AdminKitOptions, AdminKitCapability>({
    name: PLUGIN,
    capabilities: capabilitiesOf({ views }),
    reads: () => ["payload-jobs", PRESETS],
    setup: ({ config: incoming, options: { access: _access, ...options }, guard }) => {
      const replaced = {
        nav: replacedNav(incoming, options),
        graphics: replacedGraphics(incoming, options),
      };
      const config = withTranslations(
        STEPS.reduce((current, apply) => apply(current, options), incoming)
      );
      registerEndpoints(guard, options);

      return {
        ...config,
        custom: { ...config.custom, adminKit: options, [SYSTEM_KEY]: guard.system },
        onInit: async (payload) => {
          await config.onInit?.(payload);
          if (process.env.NODE_ENV === "production") {
            return;
          }
          for (const warning of await devWarnings(payload, options, replaced)) {
            payload.logger.warn(warning);
          }
        },
      };
    },
  });

export const adminKitPlugin = (
  options: GuardedPluginOptions<AdminKitOptions, AdminKitCapability>
): Plugin =>
  // Runs after workflows (0), mcp (10) and audit-log, wherever it sits in `plugins`.
  Object.assign(guardedKit(options.views)(options), { order: 100 });

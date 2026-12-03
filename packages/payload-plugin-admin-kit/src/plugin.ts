import type { Config, Plugin } from "payload";

import { applyBranding, replacedGraphics } from "./branding/config.js";
import { applyDashboard } from "./dashboard/config.js";
import { applyLists } from "./list/config.js";
import { applySidebar, replacedNav } from "./sidebar/config.js";
import { applyTopBar } from "./topbar/config.js";
import { assertSavedViews } from "./saved-view.js";
import { withTranslations } from "./translations.js";
import type { AdminKitOptions } from "./types.js";
import { applyViews } from "./views/config.js";
import { devWarnings } from "./warnings.js";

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

export const adminKitPlugin = (options: AdminKitOptions = {}): Plugin =>
  Object.assign(
    (incoming: Config): Config => {
      const replaced = {
        nav: replacedNav(incoming, options),
        graphics: replacedGraphics(incoming, options),
      };
      const config = withTranslations(
        STEPS.reduce((current, apply) => apply(current, options), incoming)
      );
      return {
        ...config,
        custom: { ...config.custom, adminKit: options },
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
    // Runs after workflows (0), mcp (10) and audit-log, wherever it sits in `plugins`.
    { order: 100 }
  );

import type { Config, Plugin } from "payload";

import { applyBranding, replacedGraphics } from "./branding/config.js";
import { applyDashboard, withGallery } from "./dashboard/config.js";
import { applyLists } from "./list/config.js";
import { applySidebar, replacedNav } from "./sidebar/config.js";
import { applyTopBar } from "./topbar/config.js";
import { withTranslations } from "./translations.js";
import type { AdminKitOptions } from "./types.js";
import { applyViews } from "./views/config.js";
import { devWarnings } from "./warnings.js";

const STEPS = [applySidebar, applyViews, applyTopBar, applyLists, applyDashboard, applyBranding];

export const adminKitPlugin = (options: AdminKitOptions = {}): Plugin =>
  Object.assign(
    (incoming: Config): Config => {
      const resolved = withGallery(options);
      const replaced = {
        nav: replacedNav(incoming, resolved),
        graphics: replacedGraphics(incoming, resolved),
      };
      const config = withTranslations(
        STEPS.reduce((current, apply) => apply(current, resolved), incoming)
      );
      return {
        ...config,
        custom: { ...config.custom, adminKit: resolved },
        onInit: async (payload) => {
          await config.onInit?.(payload);
          if (process.env.NODE_ENV === "production") {
            return;
          }
          for (const warning of await devWarnings(payload, resolved, replaced)) {
            payload.logger.warn(warning);
          }
        },
      };
    },
    // Runs after workflows (0), mcp (10) and audit-log, wherever it sits in `plugins`.
    { order: 100 }
  );

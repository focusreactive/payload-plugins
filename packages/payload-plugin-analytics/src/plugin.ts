import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";
import type { Plugin } from "payload";
import { setPluginConfig, setResolvedLayout } from "./config";
import type { AnalyticsCapability, AnalyticsOptions, AnalyticsPluginConfig } from "./types/config";
import { PLUGIN_NAME } from "./constants";
import { ANALYTICS_CAPABILITIES, GUARD_NAME } from "./constants/access";
import { MEASUREMENT_ID } from "./constants/ga4";
import { registerEndpoints } from "./endpoints";
import { ANALYTICS_SKILL } from "./mcp/skill";
import { overrideAdmin } from "./utils/config/overrideAdmin";
import { mergeTranslations } from "./utils/config/mergeTranslations";
import { registerAnalyticsMocks } from "./services/analyticsService/mockRegistry";
import { resolveLayout } from "./services/layout/resolveLayout";

const PREFIX = `[${PLUGIN_NAME}]`;

/** Why the GA4 config cannot be used, or undefined when it is complete. */
function ga4ConfigProblem(ga4: AnalyticsPluginConfig["ga4"] | undefined): string | undefined {
  if (!ga4) return "ga4 config is missing";

  if (!MEASUREMENT_ID.test(ga4.measurementId ?? "")) {
    return `ga4.measurementId "${ga4.measurementId ?? ""}" is not a valid GA4 ID (expected G-XXXXXXX, likely GA4_MEASUREMENT_ID not set)`;
  }

  if (!ga4.propertyId) return "ga4.propertyId is missing (likely GA4_PROPERTY_ID not set)";

  if (!ga4.serviceAccount?.clientEmail || !ga4.serviceAccount?.privateKey) {
    return "ga4.serviceAccount.{ clientEmail, privateKey } missing (likely GA4_CLIENT_EMAIL / GA4_PRIVATE_KEY not set)";
  }

  return undefined;
}

export const analyticsPlugin: (options: AnalyticsOptions) => Plugin = createGuardedPlugin<
  AnalyticsPluginConfig,
  AnalyticsCapability
>({
  name: GUARD_NAME,
  capabilities: ANALYTICS_CAPABILITIES,
  setup: ({ config: incomingConfig, options, guard }) => {
    if (options.disabled) return incomingConfig;

    const { resolved, registry } = resolveLayout(options);
    const adminOptions = {
      adminRegistry: options.leadActions?.adminRegistry,
      registry,
      sessionsTabComponent: resolved.sessionsTabComponent,
    };

    const problem = ga4ConfigProblem(options.ga4);
    if (problem) {
      // Credentials usually come from env vars, so the admin components stay registered (they hide
      // themselves while the plugin is not configured). Otherwise `payload generate:importmap` run
      // without GA4 env vars drops them, and a deployment that has the vars cannot render them.
      console.warn(
        `${PREFIX} Disabled: ${problem}. Endpoints not registered; the admin view stays hidden.`
      );
      return overrideAdmin(incomingConfig, adminOptions);
    }

    setPluginConfig(options);
    setResolvedLayout(resolved, registry);

    if (options.mocks === true) {
      void (async () => {
        const { defaultMocks } = await import("./services/analyticsService/mocks");
        registerAnalyticsMocks(defaultMocks);
      })();
    }

    registerEndpoints(guard, options, registry);
    guard.skill(ANALYTICS_SKILL);

    return overrideAdmin(
      {
        ...incomingConfig,
        i18n: {
          ...incomingConfig.i18n,
          translations: mergeTranslations(
            incomingConfig.i18n?.translations ?? {},
            options.translations ?? {}
          ),
        },
      },
      adminOptions
    );
  },
});

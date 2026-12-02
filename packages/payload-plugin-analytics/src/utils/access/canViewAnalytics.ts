import { principalOf } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { getPluginConfig, isPluginConfigured } from "../../config";
import type { AnalyticsCapability } from "../../types/config";

// Mirrors the guard's endpoint check for the server components, which the guard does not cover.
export async function canViewAnalytics(
  req: PayloadRequest,
  capability: AnalyticsCapability = "viewAnalytics"
): Promise<boolean> {
  if (!isPluginConfigured()) return false;

  const principal = await principalOf(req);
  if (principal.kind !== "panel" || principal.channel !== "session") return false;

  return (await getPluginConfig().access[capability]({ req })) === true;
}

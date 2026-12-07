import { holdsCapability } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { isPluginConfigured } from "../../config";
import { GUARD_NAME } from "../../constants/access";
import type { AnalyticsCapability } from "../../types/config";

export async function canViewAnalytics(
  req: PayloadRequest,
  capability: AnalyticsCapability = "viewAnalytics"
): Promise<boolean> {
  return isPluginConfigured() && (await holdsCapability(req, { plugin: GUARD_NAME, capability }));
}

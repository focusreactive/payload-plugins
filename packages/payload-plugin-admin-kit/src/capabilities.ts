import { type Guard, holdsCapability } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

import { PLUGIN } from "./constants";

export const CAPABILITIES = ["search", "customizeDashboard", "openViews"] as const;

export type AdminKitCapability = (typeof CAPABILITIES)[number];

export const holds = (req: PayloadRequest, capability: AdminKitCapability): Promise<boolean> =>
  holdsCapability(req, { plugin: PLUGIN, capability });

export const SYSTEM_KEY = "adminKitSystem";

type KitSystem = Guard<AdminKitCapability>["system"];

export const kitSystem: KitSystem = (req, reason) =>
  (req.payload.config.custom[SYSTEM_KEY] as KitSystem)(req, reason);

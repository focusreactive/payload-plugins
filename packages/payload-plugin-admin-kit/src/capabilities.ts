import { type Guard, holdsCapability } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

import { PLUGIN } from "./constants";
import type { AdminKitOptions } from "./types";

type ViewCapability = `openView:${string}`;

export type AdminKitCapability =
  | "search"
  | "customizeDashboard"
  | "personalizeSidebar"
  | ViewCapability;

const openView = (key: string): ViewCapability => `openView:${key}`;

export const capabilitiesOf = ({ views }: Pick<AdminKitOptions, "views">): AdminKitCapability[] => [
  "search",
  "customizeDashboard",
  "personalizeSidebar",
  ...Object.keys(views ?? {}).map(openView),
];

export const holds = (req: PayloadRequest, capability: AdminKitCapability): Promise<boolean> =>
  holdsCapability(req, { plugin: PLUGIN, capability });

export const opensView = (req: PayloadRequest, key: string): Promise<boolean> =>
  holds(req, openView(key));

export const openViewsOf = async (
  req: PayloadRequest,
  { views }: Pick<AdminKitOptions, "views">
): Promise<ReadonlySet<string>> => {
  const keys = Object.keys(views ?? {});
  const open = await Promise.all(keys.map((key) => opensView(req, key)));
  return new Set(keys.filter((_key, index) => open[index]));
};

export const SYSTEM_KEY = "adminKitSystem";

type KitSystem = Guard<AdminKitCapability>["system"];

export const kitSystem: KitSystem = (req, reason) =>
  (req.payload.config.custom[SYSTEM_KEY] as KitSystem)(req, reason);

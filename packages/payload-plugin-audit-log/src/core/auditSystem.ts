import type { Guard } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { type AuditCapability, SYSTEM_CONFIG_KEY } from "../constants";

export type AuditSystem = Guard<AuditCapability>["system"];

export const auditSystemOf = (req: PayloadRequest, reason: string) => {
  const bound = req.payload.config.custom?.[SYSTEM_CONFIG_KEY] as AuditSystem | undefined;
  if (!bound) {
    throw new Error("[audit-log] the plugin is not installed in this config");
  }
  return bound(req, reason);
};

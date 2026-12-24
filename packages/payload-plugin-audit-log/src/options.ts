import type { CollectionAdminOptions } from "payload";

import {
  DEFAULT_ADMIN_GROUP,
  DEFAULT_MAX_CHANGED_PATHS,
  DEFAULT_SLUG,
  LOG_PREFIX,
  MAX_RETENTION_DAYS,
} from "./constants";
import type { ClientIpSource } from "./core/clientInfo";
import type { AuditLogPluginOptions, AuditRetentionOptions } from "./types";

export type ResolvedOptions = {
  slug: string;
  adminGroup: CollectionAdminOptions["group"];
  excludedCollections: ReadonlySet<string>;
  excludedGlobals: ReadonlySet<string>;
  retention?: AuditRetentionOptions;
  recordIpAndUserAgent: boolean;
  clientIp: ClientIpSource;
  maxChangedPaths: number;
};

const isPositiveInteger = (value: unknown): boolean =>
  typeof value === "number" && Number.isInteger(value) && value > 0;

function assertPositiveInteger(name: string, value: unknown): void {
  if (!isPositiveInteger(value)) {
    throw new Error(`${LOG_PREFIX} ${name} must be a positive integer, got ${String(value)}`);
  }
}

function assertRetentionDays(days: unknown): void {
  assertPositiveInteger("retention.days", days);
  if ((days as number) > MAX_RETENTION_DAYS) {
    throw new Error(
      `${LOG_PREFIX} retention.days must be at most ${MAX_RETENTION_DAYS} (100 years), got ${String(days)}`
    );
  }
}

function normalizeClientIp(clientIp: AuditLogPluginOptions["clientIp"]): ClientIpSource {
  const header = clientIp?.header?.trim().toLowerCase();
  if (clientIp?.header !== undefined && !header) {
    throw new Error(`${LOG_PREFIX} clientIp.header must not be empty`);
  }
  if (clientIp?.trustedProxies !== undefined) {
    assertPositiveInteger("clientIp.trustedProxies", clientIp.trustedProxies);
  }
  return {
    ...(header ? { header } : {}),
    ...(clientIp?.trustedProxies === undefined ? {} : { trustedProxies: clientIp.trustedProxies }),
  };
}

export function normalizeOptions(options: AuditLogPluginOptions = {}): ResolvedOptions {
  const slug = options.slug ?? DEFAULT_SLUG;
  if (options.retention) assertRetentionDays(options.retention.days);
  if (options.maxChangedPaths !== undefined) {
    assertPositiveInteger("maxChangedPaths", options.maxChangedPaths);
  }
  return {
    slug,
    adminGroup: options.adminGroup ?? DEFAULT_ADMIN_GROUP,
    excludedCollections: new Set([slug, ...(options.excludeCollections ?? [])]),
    excludedGlobals: new Set(options.excludeGlobals),
    retention: options.retention,
    recordIpAndUserAgent: options.recordIpAndUserAgent ?? true,
    clientIp: normalizeClientIp(options.clientIp),
    maxChangedPaths: options.maxChangedPaths ?? DEFAULT_MAX_CHANGED_PATHS,
  };
}

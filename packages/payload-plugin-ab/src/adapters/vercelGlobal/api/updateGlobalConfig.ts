import type { VercelGlobalAdapterConfig } from "../config";
import { buildHeaders } from "../utils/buildHeaders";

export async function updateGlobalConfig(
  config: VercelGlobalAdapterConfig,
  manifestKey: string,
  value: unknown
) {
  const teamQuery = config.teamID ? `?teamId=${encodeURIComponent(config.teamID)}` : "";

  // security-allow server-fetch: the host is fixed to api.vercel.com; this module also loads in edge middleware, where safeFetch cannot run
  const res = await fetch(
    `https://api.vercel.com/v1/global-config/${encodeURIComponent(config.configID)}/items${teamQuery}`,
    {
      method: "PATCH",
      headers: buildHeaders(config),
      signal: AbortSignal.timeout(10_000),
      body: JSON.stringify({ items: [{ operation: "upsert", key: manifestKey, value }] }),
    }
  );
  if (!res.ok) {
    throw new Error(`Global Config update failed with status ${res.status}`);
  }
}

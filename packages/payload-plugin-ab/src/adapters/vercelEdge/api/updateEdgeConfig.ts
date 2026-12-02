import type { VercelEdgeAdapterConfig } from "../config";
import { buildHeaders } from "../utils/buildHeaders";

export async function updateEdgeConfig(
  config: VercelEdgeAdapterConfig,
  manifestKey: string,
  value: unknown
) {
  const teamQuery = config.teamID ? `?teamId=${encodeURIComponent(config.teamID)}` : "";

  const res = await fetch(
    `https://api.vercel.com/v1/edge-config/${encodeURIComponent(config.configID)}/items${teamQuery}`,
    {
      method: "PATCH",
      headers: buildHeaders(config),
      body: JSON.stringify({ items: [{ operation: "upsert", key: manifestKey, value }] }),
    }
  );
  if (!res.ok) {
    throw new Error(`Edge Config update failed with status ${res.status}`);
  }
}

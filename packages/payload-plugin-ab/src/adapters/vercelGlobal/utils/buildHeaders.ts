import type { VercelGlobalAdapterConfig } from "../config";

export function buildHeaders(config: VercelGlobalAdapterConfig): Record<string, string> {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${config.vercelRestAPIAccessToken}`,
  };
}

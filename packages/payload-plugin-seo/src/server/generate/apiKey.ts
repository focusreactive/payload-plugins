import type { SeoGenerationConfig } from "../../types/config";

export function resolveApiKey(config: SeoGenerationConfig | undefined): string | undefined {
  return config?.apiKey?.trim() || undefined;
}

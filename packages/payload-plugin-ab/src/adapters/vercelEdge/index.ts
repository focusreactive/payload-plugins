import type { ExternalStorage } from "../../types/config";
import type { Manifest } from "../../types/manifest";
import { readManifest } from "./api/readManifest";
import { updateEdgeConfig } from "./api/updateEdgeConfig";
import type { VercelEdgeAdapterConfig } from "./config";
import { PLUGIN_NAME } from "../../constants";
import { serialQueue } from "../../utils/serialQueue";

/**
 * Vercel Edge Config adapter.
 * Requires "pnpm add \@vercel/edge-config" and the following env vars:
 *   EDGE_CONFIG, EDGE_CONFIG_ID, VERCEL_REST_API_ACCESS_TOKEN
 */
export function vercelEdgeAdapter<TVariantData extends object>(
  config: VercelEdgeAdapterConfig
): ExternalStorage<TVariantData> {
  const missing = (["configID", "configURL", "vercelRestAPIAccessToken"] as const).filter(
    (key) => !config[key]
  );
  if (missing.length > 0) {
    console.warn(
      `[${PLUGIN_NAME}] vercelEdgeAdapter: missing ${missing.join(", ")} (likely EDGE_CONFIG_ID / EDGE_CONFIG / VERCEL_REST_API_ACCESS_TOKEN not set). Edge Config reads/writes will fail.`
    );
  }

  const manifestKey = config.manifestKey ?? "ab-testing";
  let localCache: Manifest<TVariantData> | null = null;
  const serialized = serialQueue();

  async function getManifest() {
    if (localCache === null) {
      localCache = await readManifest<TVariantData>(manifestKey);
    }

    return localCache;
  }

  const change = (edit: (manifest: Manifest<TVariantData>) => Manifest<TVariantData>) =>
    serialized(async () => {
      const updated = edit(await getManifest());
      await updateEdgeConfig(config, manifestKey, updated);
      localCache = updated;
    });

  return {
    write: (path, variants) => change((manifest) => ({ ...manifest, [path]: variants })),

    async read(path) {
      try {
        const manifest = await readManifest<TVariantData>(manifestKey);
        const variants: unknown = Object.hasOwn(manifest, path) ? manifest[path] : null;

        return Array.isArray(variants) ? (variants as TVariantData[]) : null;
      } catch {
        return null;
      }
    },

    clear: (path) => change(({ [path]: _cleared, ...rest }) => rest),
  };
}

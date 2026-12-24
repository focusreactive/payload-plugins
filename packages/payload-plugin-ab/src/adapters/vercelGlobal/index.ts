import type { ExternalStorage } from "../../types/config";
import type { Manifest } from "../../types/manifest";
import { createManifestReader } from "./api/createManifestReader";
import { updateGlobalConfig } from "./api/updateGlobalConfig";
import type { VercelGlobalAdapterConfig } from "./config";
import { PLUGIN_NAME } from "../../constants";
import { serialQueue } from "../../utils/serialQueue";

export type { VercelGlobalAdapterConfig } from "./config";

export function vercelGlobalAdapter<TVariantData extends object>(
  config: VercelGlobalAdapterConfig
): ExternalStorage<TVariantData> {
  const missing = (["configID", "configURL", "vercelRestAPIAccessToken"] as const).filter(
    (key) => !config[key]
  );
  if (missing.length > 0) {
    console.warn(
      `[${PLUGIN_NAME}] vercelGlobalAdapter: missing ${missing.join(", ")} (likely GLOBAL_CONFIG_ID / GLOBAL_CONFIG / VERCEL_REST_API_ACCESS_TOKEN not set). Global Config reads/writes will fail.`
    );
  }

  const manifestKey = config.manifestKey ?? "ab-testing";
  const readManifest = createManifestReader<TVariantData>(config.configURL, manifestKey);
  let localCache: Manifest<TVariantData> | null = null;
  const serialized = serialQueue();

  async function getManifest() {
    if (localCache === null) {
      localCache = await readManifest({ consistentRead: true });
    }

    return localCache;
  }

  const change = (edit: (manifest: Manifest<TVariantData>) => Manifest<TVariantData>) =>
    serialized(async () => {
      const updated = edit(await getManifest());
      await updateGlobalConfig(config, manifestKey, updated);
      localCache = updated;
    });

  return {
    write: (path, variants) => change((manifest) => ({ ...manifest, [path]: variants })),

    async read(path) {
      try {
        const manifest = await readManifest();
        const variants: unknown = Object.hasOwn(manifest, path) ? manifest[path] : null;

        return Array.isArray(variants) ? (variants as TVariantData[]) : null;
      } catch {
        return null;
      }
    },

    clear: (path) => change(({ [path]: _cleared, ...rest }) => rest),
  };
}

import type { GlobalConfigClient } from "@vercel/global-config";

import type { Manifest } from "../../../types/manifest";

export function createManifestReader<TVariantData extends object>(
  configURL: string,
  manifestKey: string
) {
  let client: GlobalConfigClient | null = null;

  return async function readManifest(): Promise<Manifest<TVariantData>> {
    try {
      if (client === null) {
        const { createClient } = await import("@vercel/global-config");
        client = createClient(configURL);
      }

      const manifest = await client.get<Manifest<TVariantData>>(manifestKey);

      return manifest ?? {};
    } catch {
      return {};
    }
  };
}

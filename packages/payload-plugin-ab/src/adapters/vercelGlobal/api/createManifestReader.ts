import type { GlobalConfigClient } from "@vercel/global-config";

import type { Manifest } from "../../../types/manifest";

export function createManifestReader<TVariantData extends object>(
  configURL: string,
  manifestKey: string
) {
  let clientPromise: Promise<GlobalConfigClient> | null = null;

  async function connect() {
    try {
      const { createClient } = await import("@vercel/global-config");
      return createClient(configURL);
    } catch (error) {
      clientPromise = null;
      throw error;
    }
  }

  function getClient() {
    clientPromise ??= connect();

    return clientPromise;
  }

  return async function readManifest(options?: {
    consistentRead?: boolean;
  }): Promise<Manifest<TVariantData>> {
    const client = await getClient();
    const manifest = await client.get<Manifest<TVariantData>>(manifestKey, options);

    return manifest ?? {};
  };
}

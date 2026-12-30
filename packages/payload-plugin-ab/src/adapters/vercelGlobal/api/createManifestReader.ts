import type { GlobalConfigClient } from "@vercel/global-config";

import type { Manifest } from "../../../types/manifest";

const READ_TIMEOUT_MS = 3000;

// The client of Global Config takes no abort signal, and a store that never answers must not hold up a visitor or a save.
const within = async <T>(milliseconds: number, answer: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error(`Global Config did not answer in ${milliseconds} ms`)),
      milliseconds
    );
  });
  try {
    return await Promise.race([answer, timeout]);
  } finally {
    clearTimeout(timer);
  }
};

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
    const manifest = await within(
      READ_TIMEOUT_MS,
      client.get<Manifest<TVariantData>>(manifestKey, options)
    );

    return manifest ?? {};
  };
}

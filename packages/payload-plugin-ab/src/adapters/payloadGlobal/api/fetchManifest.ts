const MANIFEST_TIMEOUT_MS = 3000;

export async function fetchManifest<TVariantData extends object>(
  serverURL: string,
  apiRoute: string,
  slug: string,
  path: string
): Promise<TVariantData[] | null> {
  try {
    // security-allow server-fetch: reads the public manifest from the serverURL in the project's config, in edge middleware where safeFetch cannot run
    const res = await fetch(`${serverURL}${apiRoute}/globals/${encodeURIComponent(slug)}`, {
      cache: "no-store",
      // Every page the middleware matches waits for this answer.
      signal: AbortSignal.timeout(MANIFEST_TIMEOUT_MS),
    });

    if (!res.ok) return null;

    const manifest: unknown = (await res.json())?.manifest;
    if (typeof manifest !== "object" || manifest === null || !Object.hasOwn(manifest, path)) {
      return null;
    }
    const variants: unknown = (manifest as Record<string, unknown>)[path];

    return Array.isArray(variants) ? (variants as TVariantData[]) : null;
  } catch {
    return null;
  }
}

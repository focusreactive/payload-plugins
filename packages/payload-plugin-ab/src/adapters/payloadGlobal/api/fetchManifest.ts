export async function fetchManifest<TVariantData extends object>(
  serverURL: string,
  apiRoute: string,
  slug: string,
  path: string
): Promise<TVariantData[] | null> {
  try {
    const res = await fetch(`${serverURL}${apiRoute}/globals/${encodeURIComponent(slug)}`, {
      cache: "no-store",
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

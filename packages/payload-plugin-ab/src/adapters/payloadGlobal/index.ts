import { AB_MANIFEST_GLOBAL_SLUG } from "../../constants";
import type { PayloadGlobalStorage } from "../../types/config";
import { fetchManifest } from "./api/fetchManifest";
import type { PayloadGlobalAdapterConfig } from "./config";

export function payloadGlobalAdapter<TVariantData extends object>(
  config?: PayloadGlobalAdapterConfig
): PayloadGlobalStorage<TVariantData> {
  const globalSlug = config?.globalSlug ?? AB_MANIFEST_GLOBAL_SLUG;
  const serverURL = config?.serverURL ?? "";
  const apiRoute = config?.apiRoute ?? "/api";

  return {
    globalSlug,
    read: (path) => fetchManifest<TVariantData>(serverURL, apiRoute, globalSlug, path),
  };
}

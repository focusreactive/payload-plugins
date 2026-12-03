import { GuardError, type PublicHandlerArgs } from "@focus-reactive/payload-plugin-guard";

import { readAssetToken } from "../lib/assetToken.js";
import { proxyAsset } from "../lib/proxyAsset.js";
import type { HtmlPreviewOptions } from "../types.js";

export const assetHandler =
  (options: HtmlPreviewOptions) =>
  ({ req, params }: PublicHandlerArgs<undefined>) => {
    const origin = readAssetToken(req.payload.secret, params.token);
    if (!origin) {
      throw new GuardError(404, "Not found");
    }
    const path = (req.routeParams?.path as string[] | undefined) ?? [];
    const search = new URL(req.url || "", "http://internal").search;
    return proxyAsset(options.siteOrigins, origin, path, search);
  };

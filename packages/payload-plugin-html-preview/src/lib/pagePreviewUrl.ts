import type { PayloadRequest } from "payload";

import { PAGE_PATH, PLUGIN_NAME } from "./constants.js";

// `version` only makes the admin reload the frame after a save.
export const pagePreviewUrl = (
  req: PayloadRequest,
  collection: string,
  id: number | string,
  version?: string
) =>
  `${req.payload.config.serverURL}${req.payload.config.routes.api}/${PLUGIN_NAME}${PAGE_PATH}/${collection}/${id}${version === undefined ? "" : `?v=${encodeURIComponent(version)}`}`;

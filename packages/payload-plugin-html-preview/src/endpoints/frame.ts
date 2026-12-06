import {
  GuardError,
  type PublicHandlerArgs,
  sandboxHeaders,
} from "@focus-reactive/payload-plugin-guard";

import { FRAME_ASSETS } from "../frame/assets.js";

export const frameHandler = ({ params }: PublicHandlerArgs<undefined>) => {
  const asset = Object.hasOwn(FRAME_ASSETS, params.file ?? "")
    ? FRAME_ASSETS[params.file as string]
    : undefined;
  if (!asset) {
    throw new GuardError(404, "Not found");
  }
  return new Response(asset.body, {
    headers: { ...sandboxHeaders(), "Content-Type": asset.type, "Cache-Control": "no-cache" },
  });
};

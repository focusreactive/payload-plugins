import type { Guard, PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug } from "payload";

import type { HtmlPreviewCapability, HtmlPreviewOptions } from "../types";
import { renderPage } from "./renderPage";
import { readableTarget, readId } from "./target";

export const pageHandler =
  (options: HtmlPreviewOptions, guard: Guard<HtmlPreviewCapability>) =>
  async ({ caller, req, params }: PanelHandlerArgs<undefined>) => {
    const target = await readableTarget(caller, {
      collection: guard.slug(params.collection) as CollectionSlug,
      id: readId(params.id),
    });
    return renderPage(options, req, target, { data: null });
  };

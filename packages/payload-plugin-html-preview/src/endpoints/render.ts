import {
  type Guard,
  GuardError,
  type PanelHandlerArgs,
} from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, JsonObject } from "payload";

import { readUnsaved } from "../lib/readUnsaved.js";
import { MAX_ID_LIST } from "../lib/constants.js";
import type { HtmlPreviewCapability, HtmlPreviewOptions } from "../types.js";
import { renderPage } from "./renderPage.js";
import { readableTarget, readId, type Target } from "./target.js";

type RenderInput = Target & { data: JsonObject; scrollY?: number };

const MAX_SCROLL_Y = 10_000_000;

const isRelationValue = (item: unknown) =>
  typeof item === "string" ||
  typeof item === "number" ||
  (typeof item === "object" && item !== null && "relationTo" in item && "value" in item);

const hasOversizedIdList = (value: unknown, depth = 0): boolean => {
  if (depth > 32 || typeof value !== "object" || value === null) {
    return false;
  }
  const items = Array.isArray(value) ? value : Object.values(value);
  if (Array.isArray(value) && value.length > MAX_ID_LIST && value.every(isRelationValue)) {
    return true;
  }
  return items.some((item) => hasOversizedIdList(item, depth + 1));
};

export const readRenderInput =
  (guard: Guard<HtmlPreviewCapability>) =>
  (raw: unknown): RenderInput => {
    const { collection, id, data, scrollY } = (raw ?? {}) as Record<string, unknown>;
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new GuardError(400, "data must be the document's form data");
    }
    if (hasOversizedIdList(data)) {
      throw new GuardError(400, `A list of ids may hold at most ${MAX_ID_LIST} items`);
    }
    return {
      collection: guard.slug(collection) as CollectionSlug,
      id: readId(id),
      data: data as JsonObject,
      ...(typeof scrollY === "number" && Number.isFinite(scrollY)
        ? { scrollY: Math.min(Math.max(Math.round(scrollY), 0), MAX_SCROLL_Y) }
        : {}),
    };
  };

export const renderHandler =
  (options: HtmlPreviewOptions) =>
  async ({ caller, req, input }: PanelHandlerArgs<RenderInput>) => {
    const target = await readableTarget(caller, input);
    const data = await readUnsaved(
      req,
      target.collection,
      { ...input.data, id: target.id },
      options.depth ?? 2
    );
    return renderPage(options, req, target, { data, scrollY: input.scrollY });
  };

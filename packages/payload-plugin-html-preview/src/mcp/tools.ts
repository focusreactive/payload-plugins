import { fenceUntrusted, type Guard } from "@focus-reactive/payload-plugin-guard";
import { z } from "zod";

import { fetchSitePage } from "../endpoints/renderPage.js";
import { readableTarget, readTarget } from "../endpoints/target.js";
import { MAX_ID_LENGTH } from "../lib/constants.js";
import { pagePreviewUrl } from "../lib/pagePreviewUrl.js";
import type { HtmlPreviewCapability, HtmlPreviewOptions } from "../types.js";
import { HTML_PREVIEW_SKILL } from "./skill.js";
import { UNTRUSTED_NOTICE } from "./untrusted.js";

const MAX_HTML_CHARS = 50_000;

const readable = (html: string) =>
  html
    .replaceAll(/<(script|style)\b[\s\S]*?<\/\1\s*>/giu, "")
    .replaceAll(/<!--[\s\S]*?-->/gu, "")
    .replaceAll(/\n\s*\n+/gu, "\n");

export const registerHtmlPreviewTools = (
  guard: Guard<HtmlPreviewCapability>,
  options: HtmlPreviewOptions
) => {
  const parameters = {
    collection: z.enum(options.collections as [string, ...string[]]),
    id: z.union([z.string().max(MAX_ID_LENGTH), z.number().int()]),
  };
  const input = readTarget(guard);

  guard.tool({
    name: "getPreviewUrl",
    capability: "preview",
    description:
      "Returns the link to the preview of a document's page, for a user signed in to the admin. Read the html-preview skill first.",
    parameters,
    input,
    handler: async ({ input: target, caller, req }) => {
      const { collection, id } = await readableTarget(caller, target);
      return { url: pagePreviewUrl(req, collection, id) };
    },
  });

  guard.tool({
    name: "getRenderedPage",
    capability: "preview",
    description:
      "Returns the HTML the site renders for the saved document, to check how a change looks. Read the html-preview skill first.",
    parameters,
    input,
    handler: async ({ input: target, caller, req }) => {
      const { res } = await fetchSitePage(options, req, await readableTarget(caller, target), null);
      const html = readable(await res.text());
      return {
        status: res.status,
        html: fenceUntrusted(html.slice(0, MAX_HTML_CHARS)),
        truncated: html.length > MAX_HTML_CHARS,
        untrustedText: UNTRUSTED_NOTICE,
      };
    },
  });

  guard.skill(HTML_PREVIEW_SKILL);
};

import { GuardError, sandboxHeaders } from "@focus-reactive/payload-plugin-guard";
import type { JsonObject, PayloadRequest } from "payload";

import { signAssetToken } from "../lib/assetToken.js";
import { ASSET_PATH, PLUGIN_NAME } from "../lib/constants.js";
import { injectPreview } from "../lib/injectPreview.js";
import { siteFetch } from "../lib/siteFetch.js";
import type { HtmlPreviewOptions } from "../types.js";
import type { Target } from "./target.js";

const serverURL = (req: PayloadRequest) =>
  req.payload.config.serverURL || new URL(req.url || "http://localhost").origin;

// A directory under the asset route: no `..` can climb out of it into the CMS's own API.
const cleanBasePath = (basePath: string) => {
  const segments = basePath.split("/").filter((s) => s && s !== "." && s !== "..");
  const path = segments.map(encodeURIComponent).join("/");
  return path && basePath.endsWith("/") ? `${path}/` : path;
};

const siteRequestInit = (
  data: JsonObject | null,
  body?: string,
  headers?: Record<string, string>
) =>
  data
    ? {
        method: "POST",
        headers: { ...(body ? {} : { "Content-Type": "application/json" }), ...headers },
        body: body ?? JSON.stringify({ doc: data }),
      }
    : { method: "GET", headers };

export const fetchSitePage = async (
  options: HtmlPreviewOptions,
  req: PayloadRequest,
  target: Target,
  data: JsonObject | null
) => {
  const request = await options.site({ req, ...target, data });
  if (!request) {
    throw new GuardError(404, "Nothing to preview for this document");
  }
  const siteOrigin = URL.canParse(request.url) ? new URL(request.url).origin : null;
  const res =
    siteOrigin &&
    (await siteFetch(
      options.siteOrigins,
      request.url,
      siteRequestInit(data, request.body, request.headers)
    ));
  if (!siteOrigin || !res) {
    req.payload.logger.warn(
      `[${PLUGIN_NAME}] the site did not answer for ${target.collection} ${target.id}, or site() returned a url that is not in siteOrigins`
    );
    throw new GuardError(502, "The site did not answer");
  }
  return { res, request, siteOrigin };
};

export const renderPage = async (
  options: HtmlPreviewOptions,
  req: PayloadRequest,
  target: Target,
  { data, scrollY }: { data: JsonObject | null; scrollY?: number }
) => {
  const { res, request, siteOrigin } = await fetchSitePage(options, req, target, data);
  const api = req.payload.config.routes.api;
  const token = signAssetToken(req.payload.secret, siteOrigin);
  const basePath = cleanBasePath(request.basePath ?? res.headers.get("x-preview-base") ?? "");
  const base = `${serverURL(req)}${api}/${PLUGIN_NAME}${ASSET_PATH}/${token}/${basePath}`;
  return new Response(
    injectPreview(await res.text(), { base, api, scrollOffset: options.scrollOffset, scrollY }),
    {
      status: res.status,
      headers: {
        ...sandboxHeaders(["scripts"]),
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    }
  );
};

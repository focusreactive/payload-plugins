import { createGuardedPlugin, holdsCapability } from "@focus-reactive/payload-plugin-guard";
import type { CollectionConfig, Plugin } from "payload";

import { assetHandler } from "./endpoints/asset.js";
import { frameHandler } from "./endpoints/frame.js";
import { pageHandler } from "./endpoints/page.js";
import { registerHtmlPreviewTools } from "./mcp/tools.js";
import { pagePreviewUrl } from "./lib/pagePreviewUrl.js";
import { readRenderInput, renderHandler } from "./endpoints/render.js";
import {
  ASSET_PATH,
  FRAME_PATH,
  MAX_FORM_BYTES,
  PAGE_PATH,
  PLUGIN_NAME,
  RENDER_PATH,
} from "./lib/constants.js";
import { checkSiteOrigins } from "./lib/siteFetch.js";
import type { HtmlPreviewCapability, HtmlPreviewConfig, HtmlPreviewOptions } from "./types.js";

const LISTENER = "@focus-reactive/payload-plugin-html-preview/client#ClickToEditListener";

// The admin's live preview frame shows the site's own render of the document, proxied through the
// CMS; `v` only makes the admin reload the frame after a save. The listener goes into the document
// controls, which render inside the form, with no field in the schema.
const withPreview = (collection: CollectionConfig, unsaved: boolean): CollectionConfig => ({
  ...collection,
  admin: {
    ...collection.admin,
    livePreview: {
      ...collection.admin?.livePreview,
      url: async ({ data, req }) =>
        data?.id && (await holdsCapability(req, { plugin: PLUGIN_NAME, capability: "preview" }))
          ? pagePreviewUrl(req, collection.slug, data.id, data.updatedAt ?? "")
          : null,
    },
    components: {
      ...collection.admin?.components,
      edit: {
        ...collection.admin?.components?.edit,
        beforeDocumentControls: [
          ...(collection.admin?.components?.edit?.beforeDocumentControls ?? []),
          { path: LISTENER, clientProps: { unsaved } },
        ],
      },
    },
  },
});

export const htmlPreviewPlugin: (options: HtmlPreviewOptions) => Plugin = createGuardedPlugin<
  HtmlPreviewConfig,
  HtmlPreviewCapability
>({
  name: PLUGIN_NAME,
  capabilities: ["preview"],
  manages: (options) => options.collections,
  setup: ({ config, options, guard }) => {
    checkSiteOrigins(options.siteOrigins);
    const unsaved = options.unsaved !== false;

    guard.endpoint({
      kind: "panel",
      capability: "preview",
      method: "get",
      path: `${PAGE_PATH}/:collection/:id`,
      handler: pageHandler(options, guard),
    });
    if (unsaved) {
      guard.endpoint({
        kind: "panel",
        capability: "preview",
        method: "post",
        path: RENDER_PATH,
        maxBodyBytes: MAX_FORM_BYTES,
        input: readRenderInput(guard),
        handler: renderHandler(options),
      });
    }
    registerHtmlPreviewTools(guard, options);
    guard.endpoint({
      kind: "public",
      method: "get",
      path: `${ASSET_PATH}/:token/:path*`,
      handler: assetHandler(options),
    });
    guard.endpoint({
      kind: "public",
      method: "get",
      path: `${FRAME_PATH}/:file`,
      handler: frameHandler,
    });

    return {
      ...config,
      collections: config.collections?.map((collection) =>
        options.collections.includes(collection.slug)
          ? withPreview(collection, unsaved)
          : collection
      ),
    };
  },
});

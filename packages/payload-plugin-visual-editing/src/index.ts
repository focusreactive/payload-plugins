import type { CollectionConfig, Field, GlobalConfig } from "payload";

import { createGuardedPlugin } from "@focus-reactive/payload-plugin-guard";

import type { ValueExcludePredicate } from "./excludeValues.js";
import type { Enrichment } from "./server/markedReads.js";

import { DEFAULT_IMAGE_DESCRIPTION_FIELD } from "./shared/mediaOption.js";
import { PACKAGE_NAME } from "./shared/packageName.js";
import { defaultExcludeValues } from "./excludeValues.js";
import { createReadHooks } from "./server/hooks/readHooks.js";
import {
  createGlobalUnsavedRichTextHook,
  createUnsavedRichTextHook,
} from "./server/unsavedRichText/hooks.js";
import { createSchemaCache, withSchemaCache } from "./server/schemaCache.js";
import {
  createCollectionStaleSaveHook,
  createGlobalStaleSaveHook,
} from "./server/hooks/staleSaveHook.js";
import { createStripStegaHook } from "./server/hooks/stripStegaHook.js";
import { withStoredValuesKept } from "./server/hooks/storedValuesHook.js";
import { registerVisualEditingEndpoints } from "./server/endpoints.js";
import type { RenderHtml } from "./server/endpoints.js";
import type { BlockTemplates } from "./server/rowTemplates/blockTemplates.js";
import { VISUAL_EDITING_SKILL } from "./mcp/skill.js";
import { registerPreviewTool } from "./mcp/tools.js";
import { CAPABILITIES, PLUGIN_NAME } from "./server/guarded.js";
import {
  withDocumentControlsCollection,
  withDocumentControlsGlobal,
} from "./server/withDocumentControls.js";

export {
  defaultExcludeValues,
  isHash,
  isIsoDate,
  isSlug,
  isUrl,
  type ValueExcludePredicate,
} from "./excludeValues.js";

export { stripMarkers } from "./stripMarkers.js";
export {
  OPEN_FIELD_EVENT,
  announceOpenField,
  type OpenFieldEventDetail,
} from "./shared/openFieldEvent.js";

export {
  DEFAULT_MAX_UNSAVED_STATE_LENGTH,
  DEFAULT_UNSAVED_READ_TIME_LIMIT_MS,
  readUnsavedRichText,
  type ReadUnsavedRichTextArgs,
  type UnsavedRichTextDepth,
} from "./readUnsavedRichText.js";
export { newRowOf, type NewRow, type NewRowOfArgs } from "./newRowOf.js";
export { isUnsavedRichTextRead } from "./server/unsavedRichText/readContext.js";
export type { LiveRichTextField, LiveRichTextRequest } from "./shared/protocol.js";

declare module "payload" {
  interface RequestContext {
    visualEditing?: boolean;
  }
}

const INTERNAL_COLLECTIONS = [
  "payload-preferences",
  "payload-migrations",
  "payload-locked-documents",
  "payload-jobs",
];

const BRIDGE_COMPONENT_PATH = `${PACKAGE_NAME}/admin#VisualEditingBridgeProvider`;

export type VisualEditingPluginConfig = {
  skipCollections?: string[];
  skipGlobals?: string[];
  excludeFieldNames?: string[];
  /** Value-shape predicates; any matching value is left un-stega'd. Replaces defaults when set.
   *  Omit to use `defaultExcludeValues` (URL / slug / hash / ISO-date). */
  excludeValues?: ValueExcludePredicate[];
  adminBasePath?: string;
  /** `'explicit'` (default) enriches only reads that pass `context: { visualEditing: true }`.
   *  `'auto'` enriches any Local API draft read outside the admin. */
  enrichment?: Enrichment;
  instantPreview?: boolean;
  inlineEditing?: boolean;
  rowOperations?: boolean;
  rowVisibilityField?: string;
  blockTemplates?: BlockTemplates;
  renderHtml?: RenderHtml;
  readWholeDocument?: boolean;
  imageDescriptionField?: string;
  /** Scroll the Live Preview to the block being edited in the form. Default `true`. */
  syncScroll?: boolean;
};

export type { RenderHtml } from "./server/endpoints.js";
export type {
  BlockTemplate,
  BlockTemplates,
  BlockTemplatesArgs,
} from "./server/rowTemplates/blockTemplates.js";

export const visualEditingPlugin = createGuardedPlugin<
  VisualEditingPluginConfig,
  (typeof CAPABILITIES)[number]
>({
  capabilities: CAPABILITIES,
  name: PLUGIN_NAME,
  reads: (_options, config) => [config.admin.user],
  setup: ({ config, guard, options: pluginConfig }) => {
    const skipCols = new Set([...INTERNAL_COLLECTIONS, ...(pluginConfig.skipCollections ?? [])]);
    const skipGlobals = new Set(pluginConfig.skipGlobals);
    const adminBasePath = pluginConfig.adminBasePath ?? "/admin";
    const excludeValues = pluginConfig.excludeValues ?? defaultExcludeValues;
    const enrichment = pluginConfig.enrichment ?? "explicit";
    const instantPreview = pluginConfig.instantPreview ?? false;
    const inlineEditing = instantPreview && (pluginConfig.inlineEditing ?? false);
    const excludeFieldNames = pluginConfig.excludeFieldNames ?? [];
    const imageDescriptionField =
      pluginConfig.imageDescriptionField ?? DEFAULT_IMAGE_DESCRIPTION_FIELD;
    const documentControlsOptions = {
      excludeFieldNames,
      imageDescriptionField,
      inlineEditing,
      instantPreview,
      rootLivePreview: config.admin?.livePreview,
      rowOperations: inlineEditing && (pluginConfig.rowOperations ?? true),
      ...(pluginConfig.rowVisibilityField !== undefined && {
        rowVisibilityField: pluginConfig.rowVisibilityField,
      }),
      syncScroll: pluginConfig.syncScroll ?? true,
    };

    const schemaCache = createSchemaCache({ excludeFieldNames });
    const { collectionAfterOperation, globalAfterRead, globalBeforeOperation } = createReadHooks({
      schemaCache,
      excludeValues,
      adminBasePath,
      enrichment,
      excludeFieldNames,
      imageDescriptionField,
      instantPreview,
      unmarkedCollections: skipCols,
    });
    const stripStega = createStripStegaHook();
    const refuseStaleSaves = inlineEditing ? [createCollectionStaleSaveHook()] : [];
    const refuseStaleGlobalSaves = inlineEditing ? [createGlobalStaleSaveHook()] : [];
    const unsavedRichText = instantPreview ? [createUnsavedRichTextHook(schemaCache)] : [];
    const globalUnsavedRichText = instantPreview
      ? [createGlobalUnsavedRichTextHook(schemaCache)]
      : [];
    const fieldsOf = (fields: Field[]) => (inlineEditing ? withStoredValuesKept(fields) : fields);

    registerPreviewTool(guard, adminBasePath);
    guard.skill(VISUAL_EDITING_SKILL);
    if (instantPreview) {
      registerVisualEditingEndpoints(guard, {
        blockTemplates: pluginConfig.blockTemplates,
        imageDescriptionField,
        inlineEditing,
        readWholeDocument: pluginConfig.readWholeDocument,
        renderHtml: pluginConfig.renderHtml,
        rowOperations: documentControlsOptions.rowOperations,
        rowVisibilityField: pluginConfig.rowVisibilityField,
      });
    }

    return {
      ...config,
      custom: instantPreview ? withSchemaCache(config.custom, schemaCache) : config.custom,
      collections: config.collections?.map((collection) => {
        if (skipCols.has(collection.slug)) return collection;
        const withHooks: CollectionConfig = {
          ...collection,
          fields: collection.auth ? collection.fields : fieldsOf(collection.fields),
          hooks: {
            ...collection.hooks,
            beforeChange: [
              ...(collection.auth ? [] : refuseStaleSaves),
              ...(collection.hooks?.beforeChange ?? []),
              stripStega,
            ],
            beforeRead: [...(collection.hooks?.beforeRead ?? []), ...unsavedRichText],
            afterOperation: [...(collection.hooks?.afterOperation ?? []), collectionAfterOperation],
          },
        };
        return withDocumentControlsCollection(withHooks, documentControlsOptions);
      }),
      globals: config.globals?.map((global) => {
        if (skipGlobals.has(global.slug)) return global;
        const withHooks: GlobalConfig = {
          ...global,
          fields: fieldsOf(global.fields),
          hooks: {
            ...global.hooks,
            beforeOperation: [...(global.hooks?.beforeOperation ?? []), globalBeforeOperation],
            beforeRead: [...(global.hooks?.beforeRead ?? []), ...globalUnsavedRichText],
            beforeChange: [
              ...refuseStaleGlobalSaves,
              ...(global.hooks?.beforeChange ?? []),
              stripStega,
            ],
            afterRead: [...(global.hooks?.afterRead ?? []), globalAfterRead],
          },
        };
        return withDocumentControlsGlobal(withHooks, documentControlsOptions);
      }),
      admin: {
        ...config.admin,
        components: {
          ...config.admin?.components,
          providers: [
            ...(config.admin?.components?.providers ?? []),
            {
              path: BRIDGE_COMPONENT_PATH,
              clientProps: { adminBasePath, rowOperations: documentControlsOptions.rowOperations },
            },
          ],
        },
      },
    };
  },
});

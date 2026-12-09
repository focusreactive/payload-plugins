import type { Config } from "payload";

import { describe, expect, it } from "vitest";

import { configOf } from "../support/payloadConfig";
import { withVisualEditing } from "../support/pluginHooks";

const BROADCASTER = {
  clientProps: { excludeFieldNames: ["tenant"] },
  path: "@focus-reactive/payload-plugin-visual-editing/admin#InstantPreviewBroadcaster",
};

const PREVIEW_PAGE_BRIDGE = {
  path: "@focus-reactive/payload-plugin-visual-editing/admin#PreviewPageBridge",
};

const OPEN_FORM_ANNOUNCER = {
  path: "@focus-reactive/payload-plugin-visual-editing/admin#OpenFormAnnouncer",
};

const FORM_FOCUS_SYNC = {
  path: "@focus-reactive/payload-plugin-visual-editing/admin#FormFocusSync",
};

const SCHEMA_CACHE_KEY = "@focus-reactive/payload-plugin-visual-editing/schemaCache";

const livePreview = { url: "http://localhost:3000" };

const baseConfig = configOf({
  admin: { livePreview: { collections: ["post"], globals: ["footer"] } },
  collections: [
    { admin: { livePreview }, fields: [], slug: "page" },
    { fields: [], slug: "post" },
    { fields: [], slug: "category" },
    { admin: { livePreview }, fields: [], slug: "users" },
  ],
  globals: [
    { admin: { livePreview }, fields: [], slug: "nav" },
    { fields: [], slug: "footer" },
    { fields: [], slug: "settings" },
  ],
});

const build = (instantPreview?: boolean) =>
  withVisualEditing(baseConfig, {
    excludeFieldNames: ["tenant"],
    instantPreview,
    skipCollections: ["users"],
  });

const collectionControls = (config: Config, slug: string) =>
  config.collections?.find((collection) => collection.slug === slug)?.admin?.components?.edit
    ?.beforeDocumentControls;

const globalControls = (config: Config, slug: string) =>
  config.globals?.find((global) => global.slug === slug)?.admin?.components?.elements
    ?.beforeDocumentControls;

describe("document controls", () => {
  it("adds the broadcaster where the collection or global configures live preview", async () => {
    const config = await build(true);

    expect(collectionControls(config, "page")).toEqual([
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
      BROADCASTER,
    ]);
    expect(globalControls(config, "nav")).toEqual([
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
      BROADCASTER,
    ]);
  });

  it("adds the broadcaster where the root config enables live preview", async () => {
    const config = await build(true);

    expect(collectionControls(config, "post")).toEqual([
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
      BROADCASTER,
    ]);
    expect(globalControls(config, "footer")).toEqual([
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
      BROADCASTER,
    ]);
  });

  it("announces the open form, for click-to-edit by key, where live preview is not configured", async () => {
    const config = await build(true);

    expect(collectionControls(config, "category")).toEqual([OPEN_FORM_ANNOUNCER]);
    expect(globalControls(config, "settings")).toEqual([OPEN_FORM_ANNOUNCER]);
  });

  it("keeps existing document controls ahead of the broadcaster", async () => {
    const withExistingControls = configOf({
      collections: [
        {
          admin: {
            components: { edit: { beforeDocumentControls: ["/existing#Collection"] } },
            livePreview,
          },
          fields: [],
          slug: "page",
        },
      ],
      globals: [
        {
          admin: {
            components: { elements: { beforeDocumentControls: ["/existing#Global"] } },
            livePreview,
          },
          fields: [],
          slug: "nav",
        },
      ],
    });
    const config = await withVisualEditing(withExistingControls, {
      excludeFieldNames: ["tenant"],
      instantPreview: true,
    });

    expect(collectionControls(config, "page")).toEqual([
      "/existing#Collection",
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
      BROADCASTER,
    ]);
    expect(globalControls(config, "nav")).toEqual([
      "/existing#Global",
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
      BROADCASTER,
    ]);
  });

  it("adds no scroll sync to the form where the option is off", async () => {
    const config = await withVisualEditing(baseConfig, { syncScroll: false });

    expect(collectionControls(config, "page")).toEqual([PREVIEW_PAGE_BRIDGE, OPEN_FORM_ANNOUNCER]);
  });

  it("leaves skipped collections untouched", async () => {
    expect(collectionControls(await build(true), "users")).toBeUndefined();
  });

  it("announces the preview page and the open form, for a link with a field to focus, when the option is off", async () => {
    const config = await build();

    expect(collectionControls(config, "page")).toEqual([
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
    ]);
    expect(collectionControls(config, "post")).toEqual([
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
    ]);
    expect(globalControls(config, "footer")).toEqual([
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
    ]);
  });

  it("announces the open form where live preview is not configured and the option is off", async () => {
    const config = await build();

    expect(collectionControls(config, "category")).toEqual([OPEN_FORM_ANNOUNCER]);
    expect(globalControls(config, "settings")).toEqual([OPEN_FORM_ANNOUNCER]);
  });

  it("keeps the schema cache for readUnsavedRichText in config.custom next to existing keys when the option is on", async () => {
    const config = await withVisualEditing(
      { ...baseConfig, custom: { existing: "kept" } },
      { instantPreview: true }
    );

    expect(config.custom).toMatchObject({
      [SCHEMA_CACHE_KEY]: { get: expect.any(Function) },
      existing: "kept",
    });
  });

  it("adds nothing of its own to config.custom when the option is off", async () => {
    const config = await withVisualEditing({ ...baseConfig, custom: { existing: "kept" } });

    expect(config.custom).toMatchObject({ existing: "kept" });
    expect(config.custom).not.toHaveProperty(SCHEMA_CACHE_KEY);
  });
});

describe("inline editing", () => {
  const RECEIVER = {
    clientProps: { excludeFieldNames: ["tenant"], rowOperations: true },
    path: "@focus-reactive/payload-plugin-visual-editing/admin#InlineEditReceiver",
  };
  const MEDIA_PICK_RECEIVER = {
    clientProps: { excludeFieldNames: ["tenant"], imageDescriptionField: "alt" },
    path: "@focus-reactive/payload-plugin-visual-editing/admin#MediaPickReceiver",
  };
  const RICH_TEXT_EDIT_RECEIVER = {
    clientProps: { excludeFieldNames: ["tenant"] },
    path: "@focus-reactive/payload-plugin-visual-editing/admin#RichTextEditReceiver",
  };
  const RICH_TEXT_VALUE_PATH = "/visual-editing/rich-text-value";
  const FIELD_EDIT_PATH = "/visual-editing/field-edit";
  const MEDIA_OPTIONS_PATH = "/visual-editing/media-options";

  const buildWith = (options: {
    inlineEditing?: boolean;
    instantPreview?: boolean;
    rowOperations?: boolean;
    rowVisibilityField?: string;
  }) => withVisualEditing(baseConfig, { excludeFieldNames: ["tenant"], ...options });

  const hasFieldEditEndpoint = (config: Config) =>
    (config.endpoints ?? []).some(({ path }) => path === FIELD_EDIT_PATH);

  const hasMediaOptionsEndpoint = (config: Config) =>
    (config.endpoints ?? []).some(({ path }) => path === MEDIA_OPTIONS_PATH);

  const hasRichTextValueEndpoint = (config: Config) =>
    (config.endpoints ?? []).some(({ path }) => path === RICH_TEXT_VALUE_PATH);

  it("adds the receiver of edits and the endpoint where live preview is configured", async () => {
    const config = await buildWith({ inlineEditing: true, instantPreview: true });

    expect(collectionControls(config, "page")).toEqual([
      PREVIEW_PAGE_BRIDGE,
      OPEN_FORM_ANNOUNCER,
      FORM_FOCUS_SYNC,
      BROADCASTER,
      RECEIVER,
      MEDIA_PICK_RECEIVER,
      RICH_TEXT_EDIT_RECEIVER,
    ]);
    expect(collectionControls(config, "category")).toEqual([OPEN_FORM_ANNOUNCER]);
    expect(hasFieldEditEndpoint(config)).toBe(true);
  });

  it("tells the receiver of edits to leave the rows alone when the project turns row operations off", async () => {
    const config = await buildWith({
      inlineEditing: true,
      instantPreview: true,
      rowOperations: false,
    });

    expect(collectionControls(config, "page")).toContainEqual({
      ...RECEIVER,
      clientProps: { ...RECEIVER.clientProps, rowOperations: false },
    });
  });

  it("tells the receiver of edits the field that hides a row, when the project names one", async () => {
    const config = await buildWith({
      inlineEditing: true,
      instantPreview: true,
      rowVisibilityField: "_hidden",
    });

    expect(collectionControls(config, "page")).toContainEqual({
      ...RECEIVER,
      clientProps: { ...RECEIVER.clientProps, rowVisibilityField: "_hidden" },
    });
  });

  it("adds the endpoint that lists the media an upload field can take", async () => {
    expect(
      hasMediaOptionsEndpoint(await buildWith({ inlineEditing: true, instantPreview: true }))
    ).toBe(true);
  });

  it("adds the endpoint that answers the state of a rich text field", async () => {
    expect(
      hasRichTextValueEndpoint(await buildWith({ inlineEditing: true, instantPreview: true }))
    ).toBe(true);
  });

  it("stays off unless the project turns it on", async () => {
    const config = await buildWith({ instantPreview: true });

    expect(collectionControls(config, "page")).not.toContainEqual(RICH_TEXT_EDIT_RECEIVER);
    expect(hasRichTextValueEndpoint(config)).toBe(false);
    expect(collectionControls(config, "page")).not.toContainEqual(RECEIVER);
    expect(collectionControls(config, "page")).not.toContainEqual(MEDIA_PICK_RECEIVER);
    expect(hasFieldEditEndpoint(config)).toBe(false);
    expect(hasMediaOptionsEndpoint(config)).toBe(false);
  });

  it("stays off without instant preview", async () => {
    const config = await buildWith({ inlineEditing: true });

    expect(collectionControls(config, "page")).not.toContainEqual(RECEIVER);
    expect(hasFieldEditEndpoint(config)).toBe(false);
  });
});

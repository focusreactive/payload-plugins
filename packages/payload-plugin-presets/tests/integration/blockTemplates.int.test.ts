// @vitest-environment node
import type { Block, Config, Payload, PayloadRequest } from "payload";

import {
  anyone,
  defineAccessPolicy,
  gate,
  nobody,
  withAccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { buildConfig, createLocalReq, getPayload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { BlockTemplates } from "../../src/blockTemplates";

import { presetsPlugin } from "../../src/plugin";

const START_TIMEOUT_MS = 60_000;

const heroBlock: Block = {
  slug: "hero",
  fields: [
    { name: "title", type: "text" },
    { name: "image", type: "upload", relationTo: "media" },
    { name: "gallery", type: "upload", relationTo: "media", hasMany: true },
    { name: "author", type: "relationship", relationTo: "authors" },
    { name: "authors", type: "relationship", relationTo: "authors", hasMany: true },
    { name: "either", type: "relationship", relationTo: ["pages", "authors"] },
    { name: "links", type: "array", fields: [{ name: "label", type: "text" }] },
  ],
};

const quoteBlock: Block = { slug: "quote", fields: [{ name: "quote", type: "text" }] };

const file = (name: string) => ({
  data: Buffer.from(name),
  mimetype: "text/plain",
  name,
  size: name.length,
});

const isStaff = gate(({ req }) => req.user?.collection === "users");

const readsTheMedia = gate(({ req }) => req.user?.email !== "outsider@example.com");

const policy = defineAccessPolicy({
  collections: {
    authors: { create: anyone, read: anyone, update: anyone, delete: anyone },
    media: { create: anyone, read: readsTheMedia, update: anyone, delete: anyone },
    pages: { create: anyone, read: anyone, update: anyone, delete: anyone },
    presets: { create: anyone, read: isStaff, update: anyone, delete: anyone },
    users: {
      admin: isStaff,
      create: anyone,
      delete: anyone,
      read: anyone,
      unlock: anyone,
      update: anyone,
    },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-migrations": { create: nobody, delete: nobody, read: nobody, update: nobody },
    "payload-preferences": "payload-default",
  },
  globals: {},
  jobs: { cancel: nobody, queue: nobody, run: nobody },
  plugins: { "presets-plugin": {} },
});

const providerOf = (config: Config | Payload["config"]): BlockTemplates => {
  const { visualEditing } = config.custom as { visualEditing: { blockTemplates: BlockTemplates } };
  return visualEditing.blockTemplates;
};

describe("the presets of a real project as templates", () => {
  let payload: Payload;
  let editor: PayloadRequest;
  let outsider: PayloadRequest;
  let pictureId: number | string;
  let photoId: number | string;
  let authorId: number | string;
  let pageId: number | string;
  let heroPresetId: number | string;

  const templatesFor = async (
    req: PayloadRequest,
    asked: Partial<Parameters<BlockTemplates>[0]> = {}
  ) => {
    const templates = await providerOf(payload.config)({
      blockSlugs: ["hero", "quote"],
      locale: "en",
      req,
      ...asked,
    });
    return templates.sort((one, other) => other.label.localeCompare(one.label));
  };

  beforeAll(async () => {
    const config = await withAccessPolicy(
      policy,
      buildConfig({
        collections: [
          {
            slug: "pages",
            fields: [
              { name: "title", type: "text" },
              { name: "layout", type: "blocks", blocks: [heroBlock, quoteBlock] },
            ],
          },
          { slug: "authors", fields: [{ name: "name", type: "text" }] },
          {
            slug: "media",
            fields: [{ name: "alt", type: "text" }],
            upload: { disableLocalStorage: true },
          },
          { slug: "users", auth: true, fields: [] },
        ],
        db: sqliteAdapter({ client: { url: ":memory:" } }),
        localization: { defaultLocale: "en", fallback: true, locales: ["en", "de"] },
        plugins: [presetsPlugin({ access: policy.plugins["presets-plugin"] })],
        secret: "presets-templates-test",
        telemetry: false,
        typescript: { autoGenerate: false },
      })
    );
    payload = await getPayload({ config, key: "presets-templates" });
    const signedIn = async (email: string) => {
      const user = await payload.create({
        collection: "users",
        data: { email, password: "a-long-password" },
      });
      return createLocalReq({ user: { ...user, collection: "users" } }, payload);
    };
    editor = await signedIn("editor@example.com");
    outsider = await signedIn("outsider@example.com");
    const picture = await payload.create({
      collection: "media" as never,
      data: { alt: "A launch" } as never,
      file: file("launch.txt"),
    });
    const photo = await payload.create({
      collection: "media" as never,
      data: { alt: "A photo" } as never,
      file: file("photo.txt"),
    });
    const author = await payload.create({
      collection: "authors" as never,
      data: { name: "Ada" } as never,
    });
    const page = await payload.create({
      collection: "pages" as never,
      data: { title: "Home" } as never,
    });
    pictureId = picture.id;
    photoId = photo.id;
    authorId = author.id;
    pageId = page.id;
    const heroPreset = await payload.create({
      collection: "presets" as never,
      data: {
        name: "Launch hero",
        presetBlock: [
          {
            author: authorId,
            authors: [authorId],
            blockType: "hero",
            either: { relationTo: "pages", value: pageId },
            gallery: [photoId, pictureId],
            image: photoId,
            links: [{ label: "Docs" }],
            title: "Ship faster",
          },
        ],
        preview: pictureId,
      } as never,
      locale: "en",
    });
    heroPresetId = heroPreset.id;
    await payload.create({
      collection: "presets" as never,
      data: {
        name: "Customer quote",
        presetBlock: [{ blockType: "quote", quote: "Great" }],
      } as never,
      locale: "en",
    });
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  it("hold what a block relates to as the ids the document stores, never the related documents", async () => {
    const templates = await templatesFor(editor);
    const hero = templates.find(({ blockType }) => blockType === "hero");

    expect(hero?.data).toEqual({
      author: authorId,
      authors: [authorId],
      either: { relationTo: "pages", value: pageId },
      gallery: [photoId, pictureId],
      image: photoId,
      links: [{ label: "Docs" }],
      title: "Ship faster",
    });
  });

  it("show the picture of the preview with its address and its description", async () => {
    const templates = await templatesFor(editor);

    expect(templates.map(({ data: _data, ...template }) => template)).toEqual([
      {
        blockType: "hero",
        id: String(heroPresetId),
        imageAltText: "A launch",
        imageURL: expect.stringContaining("launch.txt"),
        label: "Launch hero",
      },
      { blockType: "quote", id: expect.any(String), label: "Customer quote" },
    ]);
  });

  it("show no picture a user may not read", async () => {
    const templates = await templatesFor(outsider);

    expect(templates.map(({ label }) => label)).toEqual(["Launch hero", "Customer quote"]);
    expect(templates[0]).not.toHaveProperty("imageURL");
  });

  it("are only those of the blocks asked for", async () => {
    const templates = await templatesFor(editor, { blockSlugs: ["quote"] });

    expect(templates.map(({ label }) => label)).toEqual(["Customer quote"]);
  });

  it("are only those named in the locale of the page, with no name borrowed from another locale", async () => {
    expect(await templatesFor(editor, { locale: "de" })).toEqual([]);

    await payload.update({
      collection: "presets" as never,
      data: { name: "Startbühne" } as never,
      id: heroPresetId,
      locale: "de",
    });

    const inGerman = await templatesFor(editor, { locale: "de" });
    expect(inGerman.map(({ label }) => label)).toEqual(["Startbühne"]);
  });

  it("are the one asked for by its id, or none when it is of a block not asked for", async () => {
    const templateId = String(heroPresetId);

    const one = await templatesFor(editor, { templateId });
    const ofAnotherBlock = await templatesFor(editor, { blockSlugs: ["quote"], templateId });

    expect(one.map(({ id }) => id)).toEqual([templateId]);
    expect(one[0]?.data).toMatchObject({ image: photoId, title: "Ship faster" });
    expect(ofAnotherBlock).toEqual([]);
  });

  it("are none for someone who is not signed in", async () => {
    const anonymous = await createLocalReq({}, payload);

    await expect(templatesFor(anonymous)).rejects.toThrow();
  });
});

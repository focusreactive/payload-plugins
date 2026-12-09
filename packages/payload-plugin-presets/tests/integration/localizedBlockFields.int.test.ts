import {
  anyone,
  defineAccessPolicy,
  nobody,
  withAccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import { type Block, type Payload, buildConfig, getPayload } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { presetsPlugin } from "../../src/plugin";

const START_TIMEOUT_MS = 60_000;

const logosBlock: Block = {
  slug: "logos",
  fields: [{ name: "label", type: "text", localized: true }],
};

const everyone = { create: anyone, read: anyone, update: anyone, delete: anyone };

const policy = defineAccessPolicy({
  collections: {
    media: everyone,
    pages: everyone,
    presets: everyone,
    users: { ...everyone, admin: anyone, unlock: anyone },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-migrations": { create: nobody, delete: nobody, read: nobody, update: nobody },
    "payload-preferences": "payload-default",
  },
  globals: {},
  jobs: { cancel: nobody, queue: nobody, run: nobody },
  plugins: { "presets-plugin": {} },
});

describe("a preset of a block the project keeps in a localized blocks field", () => {
  let payload: Payload;

  beforeAll(async () => {
    const config = await withAccessPolicy(
      policy,
      buildConfig({
        collections: [
          {
            slug: "pages",
            fields: [{ name: "layout", type: "blocks", localized: true, blocks: [logosBlock] }],
          },
          { slug: "media", fields: [], upload: { disableLocalStorage: true } },
          { slug: "users", auth: true, fields: [] },
        ],
        db: sqliteAdapter({ client: { url: ":memory:" } }),
        localization: { defaultLocale: "en", fallback: true, locales: ["en", "de"] },
        plugins: [presetsPlugin({ access: policy.plugins["presets-plugin"] })],
        secret: "presets-localized-block-fields-test",
        telemetry: false,
        typescript: { autoGenerate: false },
      })
    );
    payload = await getPayload({ config, key: "presets-localized-block-fields" });
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  it("keeps a localized field of the block per locale", async () => {
    const preset = await payload.create({
      collection: "presets" as never,
      data: {
        name: "Partners",
        presetBlock: [{ blockType: "logos", label: "Our partners" }],
      } as never,
      locale: "en",
    });
    const [row] = (preset as unknown as { presetBlock: { id: string }[] }).presetBlock;
    await payload.update({
      collection: "presets" as never,
      data: {
        name: "Partner",
        presetBlock: [{ blockType: "logos", id: row?.id, label: "Unsere Partner" }],
      } as never,
      id: preset.id,
      locale: "de",
    });

    const inEnglish = await payload.findByID({
      collection: "presets" as never,
      id: preset.id,
      locale: "en",
    });

    expect(inEnglish).toMatchObject({ presetBlock: [{ label: "Our partners" }] });
  });
});

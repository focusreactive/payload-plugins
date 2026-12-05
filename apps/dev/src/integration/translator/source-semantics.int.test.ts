import type { CollectionConfig } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

// Booted with `fallback: true`: a host with fallbacks on must still translate from the original alone.

// The fake provider prefixes each value with the target locale.
const machineTranslated = (s: string, locale = "de") => `${locale}:${s}`;
const EN = "Hello from EN";

type Locale = "en" | "de" | "fr";

let ctx: TestPayload;

beforeAll(async () => {
  const collections: CollectionConfig[] = [
    { slug: "users", auth: true, fields: [] },
    {
      slug: "docs",
      versions: { drafts: true },
      fields: [{ name: "title", type: "text", localized: true }],
    },
  ];
  ctx = await bootTestPayload({ collections, fallback: true });
});

afterAll(async () => {
  await ctx.cleanup();
});

// Translations land in the draft layer, and this file boots with fallbacks on — drop either arg
// and these reads return the pre-translation value instead of nothing.
// `payload-types` is generated from the dev app's config, so this file's own slugs and locales
// need a cast.
const read = (id: string, locale: Locale) =>
  ctx.payload.findByID({
    collection: "docs",
    id,
    locale: locale as "en",
    draft: true,
    fallbackLocale: false,
  }) as Promise<Record<string, unknown>>;

const write = (id: string, locale: Locale, title: string, draft = false) =>
  ctx.payload.update({
    collection: "docs",
    id,
    locale: locale as "en",
    ...(draft ? { draft: true } : {}),
    data: { title },
  });

const translate = async (id: string, targetLng: Locale) => {
  const res = await callEndpoint(ctx.payload, "post", "/translator/enqueue", {
    body: {
      target_lng: targetLng,
      collection_slug: "docs",
      collection_id: [id],
      publish_on_translation: false,
    },
  });
  expect(res.status).toBe(200);
};

const createPublished = async (title: string) => {
  const doc = await ctx.payload.create({
    collection: "docs",
    locale: "en",
    data: { title, _status: "published" },
  });
  return String(doc.id);
};

describe("which locale a translation is taken from", () => {
  it("an empty original gives nothing, whatever another locale holds", async () => {
    const doc = await ctx.payload.create({
      collection: "docs",
      locale: "fr" as "en",
      data: { title: "Bonjour", _status: "published" },
    });
    const id = String(doc.id);
    expect((await read(id, "en")).title).toBeUndefined();

    await translate(id, "de");

    expect((await read(id, "de")).title).toBeUndefined();
  });

  it("refuses a request that names a source, and writes nothing", async () => {
    const id = await createPublished(EN);
    await write(id, "fr", "Bonjour");

    const res = await callEndpoint(ctx.payload, "post", "/translator/enqueue", {
      body: { source_lng: "fr", target_lng: "de", collection_slug: "docs", collection_id: [id] },
    });

    expect(res.status).toBe(400);
    expect((await read(id, "de")).title).toBeUndefined();
  });
});

describe("which version of the source is taken", () => {
  it("uses the newer draft when the source has one, not the published text", async () => {
    const id = await createPublished(EN);
    await write(id, "en", "EN draft edit", true);

    await translate(id, "de");

    expect((await read(id, "de")).title).toBe(machineTranslated("EN draft edit"));
  });

  it("uses the published text when the source has no newer draft", async () => {
    const id = await createPublished(EN);

    await translate(id, "de");

    expect((await read(id, "de")).title).toBe(machineTranslated(EN));
  });

  it("translates a source that was never published", async () => {
    const doc = await ctx.payload.create({
      collection: "docs",
      locale: "en",
      data: { title: "Never published", _status: "draft" },
    });
    const id = String(doc.id);

    await translate(id, "de");

    expect((await read(id, "de")).title).toBe(machineTranslated("Never published"));
  });
});

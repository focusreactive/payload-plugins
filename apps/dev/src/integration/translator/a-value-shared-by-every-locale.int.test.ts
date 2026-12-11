import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Block, CollectionConfig, Field } from "payload";

import { bootTestPayload, type TestPayload } from "./bootTestPayload";
import { callEndpoint } from "./callEndpoint";

const SHARED_TEXT = "One row for every locale.";
const LOCALIZED_TEXT = "Own rows per locale.";
const TARGETS = ["de", "fr", "es"];

const quoteBlock = (): Block => {
  return {
    slug: "quote",
    fields: [
      { name: "text", type: "textarea", localized: true },
      { name: "author", type: "text" },
    ],
  };
};

const reusingOneQuote = (slug: string, drafts: boolean): CollectionConfig => {
  const quote = quoteBlock();
  return {
    slug,
    ...(drafts ? { versions: { drafts: true } } : {}),
    fields: [
      { name: "title", type: "text", localized: true },
      { name: "localizedSections", type: "blocks", localized: true, blocks: [quote] },
      { name: "sharedSections", type: "blocks", blocks: [quote] },
    ],
  };
};

type Quote = { blockType: "quote"; text?: string; author?: string };
type Doc = { title?: string; localizedSections?: Quote[]; sharedSections?: Quote[] };

type Cta = { blockType: "cta"; title?: string };
type Page = { sections?: Cta[]; localizedSections?: Cta[] };

const QUOTES: Doc = {
  title: "Quotes",
  localizedSections: [{ blockType: "quote", text: LOCALIZED_TEXT }],
  sharedSections: [{ blockType: "quote", text: SHARED_TEXT, author: "Ada" }],
};

type Article = { meta?: { title?: string } };
type Banner = { title?: string; summary?: string };

type CreateDoc = (args: {
  collection: string;
  locale: string;
  data: Record<string, unknown>;
}) => Promise<{ id: string | number }>;

let ctx: TestPayload;

const create = async (collection: string, data: Record<string, unknown>): Promise<string> => {
  const createDoc = ctx.payload.create.bind(ctx.payload) as unknown as CreateDoc;
  const created = await createDoc({ collection, locale: "en", data });
  return String(created.id);
};

const read = async <T = Doc>(collection: string, id: string, locale: string): Promise<T> => {
  return (await ctx.payload.findByID({
    collection: collection as "users",
    id,
    locale,
  })) as unknown as T;
};

const translate = async (collection: string, id: string, targetLng: string) => {
  const res = await callEndpoint(ctx.payload, "post", "/translator/enqueue", {
    body: {
      target_lng: targetLng,
      collection_slug: collection,
      collection_id: [id],
      publish_on_translation: false,
    },
  });
  expect(res.status, JSON.stringify(res.data)).toBe(200);
};

const referencingOneTitle = (): { blocks: Block[]; collections: CollectionConfig[] } => {
  const title: Field = { name: "title", type: "text", localized: true };
  return {
    blocks: [{ slug: "cta", fields: [title] }],
    collections: [
      {
        slug: "posts",
        fields: [{ name: "meta", type: "group", localized: true, fields: [title] }],
      },
      {
        slug: "ctas",
        fields: [{ name: "sections", type: "blocks", blockReferences: ["cta"], blocks: [] }],
      },
      {
        slug: "landing",
        fields: [
          {
            name: "localizedSections",
            type: "blocks",
            localized: true,
            blockReferences: ["cta"],
            blocks: [],
          },
        ],
      },
    ],
  };
};

const sharingOneFieldConstant = (): CollectionConfig[] => {
  const title: Field = { name: "title", type: "text", localized: true };
  return [
    {
      slug: "articles",
      fields: [{ name: "meta", type: "group", localized: true, fields: [title] }],
    },
    {
      slug: "banners",
      fields: [title, { name: "summary", type: "text", localized: true }],
    },
  ];
};

beforeAll(async () => {
  const referencing = referencingOneTitle();
  ctx = await bootTestPayload({
    collections: [
      { slug: "users", auth: true, fields: [] },
      reusingOneQuote("quotes", false),
      reusingOneQuote("docs", true),
      ...referencing.collections,
      ...sharingOneFieldConstant(),
    ],
    blocks: referencing.blocks,
    autoTranslate: { targets: ["de"] },
  });
});
afterAll(async () => {
  await ctx?.cleanup();
});

describe("a value Payload stores once for every locale is never translated", () => {
  let id: string;

  beforeAll(async () => {
    id = await create("quotes", QUOTES);
    for (const target of TARGETS) await translate("quotes", id, target);
  });

  it("leaves the shared quote byte for byte as written, in every locale", async () => {
    for (const locale of ["en", ...TARGETS]) {
      const doc = await read("quotes", id, locale);
      expect(doc.sharedSections?.[0]?.text, locale).toBe(SHARED_TEXT);
    }
  });

  it("translates the localized quote into each target", async () => {
    for (const target of TARGETS) {
      const doc = await read("quotes", id, target);
      expect(doc.localizedSections?.[0]?.text, target).toBe(`${target}:${LOCALIZED_TEXT}`);
    }
  });

  it("leaves the shared quote alone when a save triggers auto-translate", async () => {
    const docId = await create("docs", { ...QUOTES, _status: "published" });

    const en = await read("docs", docId, "en");
    const de = await read("docs", docId, "de");
    expect(de.localizedSections?.[0]?.text, "the run did happen").toBe(`de:${LOCALIZED_TEXT}`);
    expect(en.sharedSections?.[0]?.text).toBe(SHARED_TEXT);
  });
});

describe("a field of a config block Payload stores once is never translated", () => {
  const PAGE_TARGETS = ["de", "fr"];
  let sharedId: string;
  let localizedId: string;

  beforeAll(async () => {
    sharedId = await create("ctas", { sections: [{ blockType: "cta", title: SHARED_TEXT }] });
    localizedId = await create("landing", {
      localizedSections: [{ blockType: "cta", title: LOCALIZED_TEXT }],
    });
    for (const target of PAGE_TARGETS) {
      await translate("ctas", sharedId, target);
      await translate("landing", localizedId, target);
    }
  });

  it("config block: leaves the shared title byte for byte as written, in every locale", async () => {
    for (const locale of ["en", ...PAGE_TARGETS]) {
      const page = await read<Page>("ctas", sharedId, locale);
      expect(page.sections?.[0]?.title, locale).toBe(SHARED_TEXT);
    }
  });

  it("config block: translates the localized use of the same block", async () => {
    for (const target of PAGE_TARGETS) {
      const page = await read<Page>("landing", localizedId, target);
      expect(page.localizedSections?.[0]?.title, target).toBe(`${target}:${LOCALIZED_TEXT}`);
    }
  });
});

describe("a plain field Payload stores once for every locale is never translated", () => {
  const SUMMARY = "A banner of its own.";
  let bannerId: string;
  let articleId: string;

  beforeAll(async () => {
    articleId = await create("articles", { meta: { title: LOCALIZED_TEXT } });
    bannerId = await create("banners", { title: SHARED_TEXT, summary: SUMMARY });
    for (const target of TARGETS) {
      await translate("articles", articleId, target);
      await translate("banners", bannerId, target);
    }
  });

  it("plain field: leaves the shared title byte for byte as written, in every locale", async () => {
    for (const locale of ["en", ...TARGETS]) {
      const banner = await read<Banner>("banners", bannerId, locale);
      expect(banner.title, locale).toBe(SHARED_TEXT);
    }
  });

  it("plain field: translates the banner's own localized summary into each target", async () => {
    for (const target of TARGETS) {
      const banner = await read<Banner>("banners", bannerId, target);
      expect(banner.summary, target).toBe(`${target}:${SUMMARY}`);
    }
  });

  it("plain field: translates the same title inside the localized group", async () => {
    for (const target of TARGETS) {
      const article = await read<Article>("articles", articleId, target);
      expect(article.meta?.title, target).toBe(`${target}:${LOCALIZED_TEXT}`);
    }
  });
});

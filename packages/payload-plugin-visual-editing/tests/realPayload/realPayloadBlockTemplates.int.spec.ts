import type { Access, Payload, PayloadRequest } from "payload";

import { createLocalReq } from "payload";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { BlockTemplate, BlockTemplatesArgs } from "../../src/index";

import { VE_BLOCK_TEMPLATE_PATH, VE_BLOCK_TEMPLATES_PATH } from "../../src/shared/protocol";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, READER, signIn } from "../support/unsavedRichTextRequests";

type Answer = { status: number; body: Record<string, unknown> };

const everyoneButTheReader: Access = ({ req }) => req.user?.email !== READER.email;

const HERO_TEMPLATE: BlockTemplate = {
  blockType: "hero",
  data: { heading: "Ship faster", secretNote: "only for the admin" },
  id: "t-hero",
  imageAltText: "A hero",
  imageURL: "/media/hero.png",
  label: "Launch hero",
};

const QUOTE_TEMPLATE: BlockTemplate = {
  blockType: "quote",
  data: { quote: "Great" },
  id: "t-quote",
  label: "Customer quote",
};

const postTo = async (
  payload: Payload,
  path: string,
  body: unknown,
  headers: Headers | null,
  contentType = "application/json"
): Promise<Answer> => {
  const endpoint = payload.config.endpoints.find((candidate) => candidate.path === path);
  const user = headers ? (await payload.auth({ headers })).user : null;
  const sent = new Headers(headers ?? undefined);
  sent.set("Content-Type", contentType);
  const req = await createLocalReq(
    { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
    payload
  );
  req.text = async () => JSON.stringify(body);
  const response = (await endpoint!.handler(req)) as Response;
  return { body: (await response.json()) as Record<string, unknown>, status: response.status };
};

describe("the block templates endpoints", () => {
  let payload: Payload;
  let editor: Headers;
  let reader: Headers;
  let pageId: string;
  let asked: BlockTemplatesArgs[];
  let provided: () => unknown;

  const fieldOf = (path: string, locale: string | undefined = "en") => ({
    collectionSlug: "pages",
    docId: pageId,
    kind: "collection",
    path,
    ...(locale !== undefined && { locale }),
  });

  const list = (path: string, headers: Headers | null = editor, locale?: string) =>
    postTo(payload, VE_BLOCK_TEMPLATES_PATH, fieldOf(path, locale ?? "en"), headers);

  const one = (path: string, templateId: string, headers: Headers | null = editor) =>
    postTo(payload, VE_BLOCK_TEMPLATE_PATH, { ...fieldOf(path), templateId }, headers);

  beforeAll(async () => {
    payload = await startRealPayload({
      canUpdate: everyoneButTheReader,
      name: "block-templates",
      plugin: {
        blockTemplates: (args) => {
          asked.push(args);
          return provided() as BlockTemplate[];
        },
        inlineEditing: true,
        instantPreview: true,
      },
    });
    editor = await signIn(payload, EDITOR);
    reader = await signIn(payload, READER);
    const page = await payload.create({ collection: "pages", data: { title: "Home" } });
    pageId = String(page.id);
  }, START_TIMEOUT_MS);

  afterAll(async () => {
    await payload.db.destroy?.();
  });

  beforeEach(() => {
    asked = [];
    provided = () => [HERO_TEMPLATE, QUOTE_TEMPLATE];
  });

  it("lists the templates of the blocks the field declares, without their data", async () => {
    const { body, status } = await list("layout");

    expect(status).toBe(200);
    expect(body.templates).toEqual([
      {
        blockType: "hero",
        id: "t-hero",
        imageAltText: "A hero",
        imageURL: "/media/hero.png",
        label: "Launch hero",
      },
    ]);
    expect(JSON.stringify(body)).not.toContain("only for the admin");
  });

  it("lists the templates of a block the field refers to by its slug", async () => {
    const { body } = await list("sections");

    expect((body.templates as { id: string }[]).map(({ id }) => id)).toEqual(["t-quote"]);
  });

  it("asks the provider with the request of the user, the blocks, the locale, the document and the path", async () => {
    await list("layout", editor, "de");

    expect(asked).toHaveLength(1);
    const [{ blockSlugs, document, locale, path, req }] = asked as [BlockTemplatesArgs];
    expect(blockSlugs).toEqual(["hero"]);
    expect(locale).toBe("de");
    expect(path).toBe("layout");
    expect(document).toEqual({ collectionSlug: "pages", docId: pageId, kind: "collection" });
    expect(req.user?.email).toBe(EDITOR.email);
  });

  it("lists nothing for a field that holds no blocks or does not exist, and asks the provider nothing", async () => {
    expect((await list("links")).body.templates).toEqual([]);
    expect((await list("title")).body.templates).toEqual([]);
    expect((await list("missing")).body.templates).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("lists nothing for a user who may not update the document", async () => {
    const { body } = await list("layout", reader);

    expect(body.templates).toEqual([]);
    expect(asked).toEqual([]);
  });

  it("refuses a request without a signed-in user", async () => {
    const { body, status } = await list("layout", null);

    expect(status).toBe(401);
    expect(body.templates).toEqual([]);
  });

  it("refuses a locale the project does not have and a body that is not JSON", async () => {
    const unknownLocale = await list("layout", editor, "fr");
    const asText = await postTo(
      payload,
      VE_BLOCK_TEMPLATES_PATH,
      fieldOf("layout"),
      editor,
      "text/plain"
    );

    expect(unknownLocale.status).toBe(400);
    expect(asText.status).toBe(400);
    expect(asked).toEqual([]);
  });

  it("leaves out what the provider gave that is no template", async () => {
    provided = () => [HERO_TEMPLATE, { id: "no-block" }, { ...HERO_TEMPLATE, data: "text" }, null];

    const { body } = await list("layout");

    expect((body.templates as { id: string }[]).map(({ id }) => id)).toEqual(["t-hero"]);
  });

  it("answers no templates and an error status when the provider throws", async () => {
    provided = () => {
      throw new Error("the presets are gone");
    };

    const { body, status } = await list("layout");

    expect(status).toBeGreaterThanOrEqual(400);
    expect(body.templates).toEqual([]);
  });

  it("answers one template with its data, for the admin that adds the row", async () => {
    const { body, status } = await one("layout", "t-hero");

    expect(status).toBe(200);
    expect(body.template).toEqual({
      blockType: "hero",
      data: HERO_TEMPLATE.data,
      id: "t-hero",
    });
  });

  it("answers no template for an id it does not know, for a block the field does not declare, or to a reader", async () => {
    expect((await one("layout", "t-missing")).body.template).toBeNull();
    expect((await one("layout", "t-quote")).body.template).toBeNull();
    expect((await one("layout", "t-hero", reader)).body.template).toBeNull();
    expect((await one("layout", "t-hero", null)).status).toBe(401);
  });
});

import { type Access, type Payload, type PayloadRequest, createLocalReq } from "payload";

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { BlockTemplate, BlockTemplatesArgs } from "../../src/index";

import { BLOCK_TEMPLATES_LIMIT } from "../../src/server/rowTemplates/blockTemplates";
import { VE_BLOCK_TEMPLATE_PATH, VE_BLOCK_TEMPLATES_PATH } from "../../src/shared/protocol";

import { START_TIMEOUT_MS, startRealPayload } from "../support/realPayload";
import { EDITOR, READER, signIn } from "../support/unsavedRichTextRequests";
import { withBody } from "../support/accessPolicy";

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

const HOST_OF_THE_SERVER = "cms.example.com";

const FROM_THE_ADMIN = { Origin: `https://${HOST_OF_THE_SERVER}` };

const FROM_THE_SITE = { Origin: "https://www.example.com" };

const postTo = async (
  payload: Payload,
  path: string,
  body: unknown,
  {
    headers,
    contentType = "application/json",
    ofTheBrowser = FROM_THE_ADMIN,
  }: { headers: Headers | null; contentType?: string; ofTheBrowser?: Record<string, string> }
): Promise<Answer & { headers: Headers }> => {
  const endpoint = payload.config.endpoints.find((candidate) => candidate.path === path);
  const user = headers ? (await payload.auth({ headers })).user : null;
  const sent = new Headers(headers ?? undefined);
  sent.set("Content-Type", contentType);
  sent.set("Host", HOST_OF_THE_SERVER);
  sent.set("X-Forwarded-Proto", "https");
  for (const [name, value] of Object.entries(ofTheBrowser)) sent.set(name, value);
  const req = await createLocalReq(
    { req: { headers: sent } as Partial<PayloadRequest>, user: user ?? undefined },
    payload
  );
  withBody(req, JSON.stringify(body));
  const response = (await endpoint!.handler(req)) as Response;
  return {
    body: (await response.json()) as Record<string, unknown>,
    headers: response.headers,
    status: response.status,
  };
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
    postTo(payload, VE_BLOCK_TEMPLATES_PATH, fieldOf(path, locale ?? "en"), { headers });

  const one = (
    path: string,
    templateId: string,
    headers: Headers | null = editor,
    ofTheBrowser?: Record<string, string>
  ) =>
    postTo(
      payload,
      VE_BLOCK_TEMPLATE_PATH,
      { ...fieldOf(path), templateId },
      { headers, ofTheBrowser }
    );

  beforeAll(async () => {
    payload = await startRealPayload({
      canUpdate: everyoneButTheReader,
      cors: [FROM_THE_SITE.Origin],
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
        imageURL: expect.stringMatching(/^https?:\/\/[^/]+\/media\/hero\.png$/u),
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
    expect(body.templates).toBeUndefined();
  });

  it("refuses a locale the project does not have, and a body that is not JSON as an unsupported type", async () => {
    const unknownLocale = await list("layout", editor, "fr");
    const asText = await postTo(payload, VE_BLOCK_TEMPLATES_PATH, fieldOf("layout"), {
      contentType: "text/plain",
      headers: editor,
    });

    expect(unknownLocale.status).toBe(400);
    expect(asText.status).toBe(415);
    expect(asked).toEqual([]);
  });

  it("leaves out what the provider gave that is no template", async () => {
    provided = () => [HERO_TEMPLATE, { id: "no-block" }, { ...HERO_TEMPLATE, data: "text" }, null];

    const { body } = await list("layout");

    expect((body.templates as { id: string }[]).map(({ id }) => id)).toEqual(["t-hero"]);
  });

  it("answers no templates and an error status when the provider throws, and logs the error", async () => {
    const failure = new Error("the presets are gone");
    const logged = vi.spyOn(payload.logger, "error").mockImplementation(() => undefined);
    provided = () => {
      throw failure;
    };

    const { body, status } = await list("layout");

    expect(status).toBeGreaterThanOrEqual(400);
    expect(body.templates).toEqual([]);
    expect(logged).toHaveBeenCalledWith(expect.objectContaining({ err: failure }));
    logged.mockRestore();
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

  it("asks the provider for that one template by its id, and still answers only the one asked for", async () => {
    await one("layout", "t-hero");

    expect(asked.at(-1)).toMatchObject({ blockSlugs: ["hero"], templateId: "t-hero" });

    await list("layout");
    expect(asked.at(-1)).not.toHaveProperty("templateId");

    provided = () => [{ ...HERO_TEMPLATE, id: "t-other" }, HERO_TEMPLATE];
    expect((await one("layout", "t-hero")).body.template).toMatchObject({ id: "t-hero" });
  });

  it("lists a template once, the first of an id, and no more than the limit", async () => {
    provided = () => [
      HERO_TEMPLATE,
      { ...HERO_TEMPLATE, label: "Again" },
      ...Array.from({ length: BLOCK_TEMPLATES_LIMIT + 5 }, (_unused, position) => ({
        ...HERO_TEMPLATE,
        id: `t-${position}`,
      })),
    ];

    const templates = (await list("layout")).body.templates as { id: string; label: string }[];

    expect(templates).toHaveLength(BLOCK_TEMPLATES_LIMIT);
    expect(templates.filter(({ id }) => id === "t-hero")).toEqual([
      expect.objectContaining({ label: "Launch hero" }),
    ]);
  });

  describe("what a template holds", () => {
    it("is answered to the origin of the server alone: a script of the site is refused before the provider is asked", async () => {
      const refused = await one("layout", "t-hero", editor, FROM_THE_SITE);

      expect(refused.status).toBe(403);
      expect(refused.body.template).toBeNull();
      expect(asked).toEqual([]);
    });

    it("is refused to a request the browser calls cross-site or same-site, whatever its origin says", async () => {
      for (const site of ["cross-site", "same-site", "none"]) {
        const refused = await one("layout", "t-hero", editor, {
          ...FROM_THE_ADMIN,
          "Sec-Fetch-Site": site,
        });
        expect(refused.status).toBe(403);
      }
    });

    it("is refused to a request that names no origin at all", async () => {
      expect((await one("layout", "t-hero", editor, {})).status).toBe(403);
    });

    it("is answered to a request the browser calls same-origin", async () => {
      const answered = await one("layout", "t-hero", editor, { "Sec-Fetch-Site": "same-origin" });

      expect(answered.body.template).toMatchObject({ id: "t-hero" });
    });

    it("is refused to a site the project lists in its cors, while the list of templates is answered", async () => {
      const ofOne = await one("layout", "t-hero", editor, FROM_THE_SITE);
      const ofTheList = await postTo(payload, VE_BLOCK_TEMPLATES_PATH, fieldOf("layout"), {
        headers: editor,
        ofTheBrowser: FROM_THE_SITE,
      });

      expect(payload.config.cors).toEqual([FROM_THE_SITE.Origin]);
      expect(ofOne.status).toBe(403);
      expect(ofOne.body).toMatchObject({ template: null });
      expect(JSON.stringify(ofOne.body)).not.toContain("secretNote");
      expect(ofTheList.status).toBe(200);
      expect(ofTheList.body.templates).not.toEqual([]);
    });

    it("is refused to the origin of the server asked by another scheme", async () => {
      const refused = await one("layout", "t-hero", editor, {
        Origin: `http://${HOST_OF_THE_SERVER}`,
      });

      expect(refused.status).toBe(403);
    });
  });
});

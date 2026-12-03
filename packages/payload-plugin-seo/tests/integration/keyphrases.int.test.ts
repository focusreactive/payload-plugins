import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { KEYPHRASES_COLLECTION_SLUG } from "../../src/constants";
import { boot, type Booted, createPage, json, signIn, type Who } from "./support/fixture";

let booted: Booted;
let headers: Record<Who, Record<string, string>>;
let ownPage: string;
let sharedPage: string;
let privatePage: string;

const as = (who?: Who) => (who ? headers[who] : {});
const target = (docId: string) => ({ collection: "pages", docId, locale: "en" });
const query = (params: Record<string, string>) => new URLSearchParams(params).toString();

const getKeyphrases = (docId: string, who?: Who) =>
  booted.request(`/seo/keyphrases?${query(target(docId))}`, { headers: as(who) });
const putKeyphrases = (docId: string, keyphrases: unknown[], who?: Who) =>
  booted.request("/seo/keyphrases", json({ ...target(docId), keyphrases }, as(who), "PUT"));
const getUsage = (docId: string, phrase: string, who?: Who) =>
  booted.request(`/seo/keyphrase-usage?${query({ ...target(docId), phrase })}`, {
    headers: as(who),
  });
const suggestLinks = (docId: string, text: string, who?: Who) =>
  booted.request("/seo/link-suggestions", json({ ...target(docId), text }, as(who)));

const storedRows = async (docId: string) =>
  (
    await booted.payload.find({
      collection: KEYPHRASES_COLLECTION_SLUG as never,
      where: { docId: { equals: docId } },
      overrideAccess: true,
    })
  ).docs;

beforeAll(async () => {
  booted = await boot();
  const signedIn = await signIn(booted);
  headers = signedIn.headers;
  const { users } = signedIn;
  const { payload } = booted;
  ownPage = await createPage(payload, { title: "Editor page", owner: users.editor.id });
  sharedPage = await createPage(payload, {
    title: "Shared page",
    owner: users.admin.id,
    shared: true,
  });
  privatePage = await createPage(payload, { title: "Private page", owner: users.admin.id });
  for (const [page, text] of [
    [sharedPage, "headless cms"],
    [privatePage, "payload plugins"],
  ] as const) {
    expect((await putKeyphrases(page, [{ text }], "admin")).status).toBe(200);
  }
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("who may read and write keyphrases", () => {
  const sends = [
    { name: "reading keyphrases", send: (id: string, who?: Who) => getKeyphrases(id, who) },
    { name: "writing keyphrases", send: (id: string, who?: Who) => putKeyphrases(id, [], who) },
    { name: "keyphrase usage", send: (id: string, who?: Who) => getUsage(id, "cms", who) },
    { name: "link suggestions", send: (id: string, who?: Who) => suggestLinks(id, "cms", who) },
  ];

  it.each(sends)("$name refuses anonymous, foreign and unentitled callers", async ({ send }) => {
    expect((await send(ownPage)).status).toBe(401);
    expect((await send(ownPage, "customer")).status).toBe(403);
    expect((await send(ownPage, "guest")).status).toBe(403);
  });

  it.each(sends)("$name refuses a document the caller cannot read", async ({ send }) => {
    expect((await send(privatePage, "editor")).status).toBe(404);
  });

  it("refuses writes to a readable document the caller cannot update", async () => {
    expect((await putKeyphrases(sharedPage, [{ text: "taken over" }], "editor")).status).toBe(403);
    expect((await getKeyphrases(sharedPage, "editor")).status).toBe(200);
    expect(await (await getKeyphrases(sharedPage, "editor")).json()).toMatchObject({
      keyphrases: [{ text: "headless cms" }],
      canUpdate: false,
    });
  });

  it("refuses writes without the capability to edit keyphrases", async () => {
    expect((await putKeyphrases(sharedPage, [{ text: "x" }], "viewer")).status).toBe(403);
    expect(await (await getKeyphrases(sharedPage, "admin")).json()).toMatchObject({
      keyphrases: [{ text: "headless cms" }],
      canUpdate: true,
    });
  });

  it("refuses a collection the plugin does not index", async () => {
    const res = await booted.request(
      `/seo/keyphrases?${query({ collection: "users", docId: "1", locale: "en" })}`,
      { headers: as("admin") }
    );
    expect(res.status).toBe(400);
  });

  it("keeps the keyphrase rows out of the collection APIs, even for an admin", async () => {
    const [row] = await storedRows(sharedPage);
    const rest = `/${KEYPHRASES_COLLECTION_SLUG}`;
    const requests = [
      booted.request(rest, { headers: as("admin") }),
      booted.request(`${rest}/${row?.id}`, { headers: as("admin") }),
      booted.request(
        rest,
        json({ docCollection: "pages", docId: "1", locale: "en", keyphrases: [] }, as("admin"))
      ),
      booted.request(`${rest}/${row?.id}`, json({ keyphrases: [] }, as("admin"), "PATCH")),
      booted.request(`${rest}/${row?.id}`, { method: "DELETE", headers: as("admin") }),
    ];
    for (const res of await Promise.all(requests)) {
      expect(res.status).toBe(403);
    }
    expect(await storedRows(sharedPage)).toHaveLength(1);
  });
});

describe("keyphrases of a document the caller may edit", () => {
  it("stores, reads back and reports the keyphrases", async () => {
    const keyphrases = [{ text: "Headless CMS", synonyms: ["content platform"] }];
    expect(await (await putKeyphrases(ownPage, keyphrases, "editor")).json()).toEqual({
      keyphrases,
    });
    expect(await (await getKeyphrases(ownPage, "editor")).json()).toEqual({
      keyphrases,
      indexed: true,
      canUpdate: true,
    });
    expect(await storedRows(ownPage)).toMatchObject([{ intents: ["cms headless"] }]);
  });

  it("names only the other documents the caller can read that share the keyphrase", async () => {
    await putKeyphrases(privatePage, [{ text: "cms headless" }], "admin");
    const res = await getUsage(ownPage, "headless CMS", "editor");
    expect(await res.json()).toEqual({
      docs: [{ collection: "pages", id: sharedPage, title: "Shared page" }],
    });
    const forAdmin = await (await getUsage(ownPage, "headless CMS", "admin")).json();
    expect(forAdmin.docs).toHaveLength(2);
  });

  it("suggests links only to documents the caller can read", async () => {
    await putKeyphrases(privatePage, [{ text: "payload plugins" }], "admin");
    const text = "Our headless cms ships payload plugins.";
    const { suggestions } = (await (await suggestLinks(ownPage, text, "editor")).json()) as {
      suggestions: { id: string }[];
    };
    expect(suggestions.map((s) => s.id)).toEqual([sharedPage]);
    const forAdmin = (await (await suggestLinks(ownPage, text, "admin")).json()) as {
      suggestions: { id: string }[];
    };
    expect(forAdmin.suggestions.map((s) => s.id).sort()).toEqual([privatePage, sharedPage].sort());
  });

  it("removes a document's keyphrases when the document is deleted", async () => {
    const res = await booted.request(`/pages/${ownPage}`, {
      method: "DELETE",
      headers: as("admin"),
    });
    expect(res.status).toBe(200);
    expect(await storedRows(ownPage)).toEqual([]);
  });
});

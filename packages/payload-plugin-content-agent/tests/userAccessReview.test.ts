// What a person with limits keeps, reads and copies, on a real Payload behind the real endpoints.
import { todayOf } from "../src/agent/currentDate.js";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { ADMIN_URL, startSite } from "./realPayload/site.js";
import type { Person, Site } from "./realPayload/site.js";
import { richBody } from "./realPayload/schema.js";

describe.skipIf(!ADMIN_URL)("the limits of a person in one chat", { timeout: 60_000 }, () => {
  let site: Site;

  beforeAll(async () => {
    site = await startSite();
  }, 120_000);
  afterAll(async () => site?.close(), 60_000);

  it("keeps closed values deep in groups and rows that the edit does not name", async () => {
    const { id } = await site.add("dossiers", {
      title: "Old",
      seo: { heading: "h", deep: { flag: "keep" } },
      rows: [{ label: "r", meta: { sku: "S1" }, parts: [{ price: "9" }] }],
    });
    const target = { collection: "dossiers", id };
    const editor = await site.person("editor");
    const conversationId = randomUUID();
    const values = {
      seo: { heading: "h", deep: { flag: "keep" } },
      rows: [{ label: "r", meta: { sku: "S1" }, parts: [{ price: "9" }] }],
    };
    const { results } = await site.chat(
      editor,
      [["updateDocument", { ...target, data: { title: "New" } }]],
      { conversationId }
    );

    expect(results[0].error).toBeUndefined();
    expect(await site.stored("dossiers", id)).toMatchObject({ title: "New", ...values });
    await site.post(editor, "/content-agent/discard", { conversationId, documents: [target] });
    expect(await site.stored("dossiers", id)).toMatchObject({ title: "Old", ...values });
  });

  describe("a text that the person may read and not change", () => {
    const article = () =>
      site.add("articles", {
        title: "Tea",
        meta: { description: "short" },
        canonical: "https://example.com/tea",
        content: richBody("green leaves", { margin: "secret", campaign: "spring" }),
        layout: [{ blockType: "banner", words: "Fresh harvest" }],
        data: [{ id: "keep", n: 1 }],
      });
    const readAs = async (who: Person, id: unknown) =>
      (
        await site.chat(who, [
          ["readDocument", { collection: "articles", id, view: "text" }],
          ["readDocument", { collection: "articles", id, view: "links" }],
          ["searchContent", { collection: "articles", query: "harvest" }],
          ["checkLinks", { collection: "articles", ids: [id] }],
          ["getBlockLibrary", { collection: "articles" }],
        ])
      ).results;

    it("is there for every tool that reads", async () => {
      const { id } = await article();
      const forEditor = await readAs(await site.person("editor"), id);
      const [text, links, found, checked, library] = forEditor.map((entry) =>
        JSON.stringify(entry)
      );

      expect(text).toContain("Fresh harvest");
      expect(links).toContain("example.com");
      // The answer repeats the query, so only the count shows a match.
      expect(JSON.parse(found).totalMatches).toBeGreaterThan(0);
      expect(JSON.parse(checked).links).toBeGreaterThan(0);
      expect(library).toContain("banner");
      expect(JSON.stringify(forEditor)).not.toMatch(/secret|spring/u);
      const forAdmin = await readAs(await site.person("admin"), id);

      expect(forAdmin[0].complete).toBe(forEditor[0].complete);
      expect(JSON.stringify(forAdmin[0])).toContain("Fresh harvest");
    });

    it("is a source for a copy of a block", async () => {
      const source = await article();
      const target = await site.add("dossiers", { title: "Plan" });
      const { results } = await site.chat(await site.person("editor"), [
        [
          "copyBlock",
          {
            fromCollection: "articles",
            fromId: source.id,
            blockId: source.layout[0].id,
            toCollection: "dossiers",
            toId: target.id,
          },
        ],
      ]);

      expect(results[0].error).toBeUndefined();
      expect(await site.stored("dossiers", target.id)).toMatchObject({
        layout: [{ words: "Fresh harvest" }],
      });
    });

    it("is left out of a clone, which names it", async () => {
      const { id } = await article();
      const clone = async (who: Person) =>
        (
          await site.chat(who, [
            ["cloneDocument", { collection: "articles", sourceId: id, data: { title: "Copy" } }],
          ])
        ).results[0];
      const byEditor = await clone(await site.person("editor"));

      expect(byEditor.ok).toBe(true);
      for (const name of ["canonical", "content", "layout"])
        expect(byEditor.accessNote).toContain(`"${name}"`);
      expect(JSON.stringify(byEditor)).not.toContain("verbatim");
      expect(await site.stored("articles", byEditor.id)).toMatchObject({
        title: "Copy",
        meta: { description: "short" },
        data: [{ id: "keep", n: 1 }],
      });
      const byAdmin = await clone(await site.person("admin"));

      expect(byAdmin.accessNote).toBeUndefined();
      expect(await site.stored("articles", byAdmin.id)).toMatchObject({
        canonical: "https://example.com/tea",
        layout: [{ words: "Fresh harvest" }],
      });
    });
  });

  describe("an account", () => {
    const rowsOf = async (conversationId: string) => {
      const { changesets } = await site.memory();

      return changesets.listStored(conversationId);
    };

    const change = (who: Person, id: unknown, data: object, conversationId = randomUUID()) =>
      site.confirm(who, ["updateDocument", { collection: "users", id, data }], conversationId);

    it("takes the own id as a text and as a number", async () => {
      const editor = await site.person("editor");

      for (const [id, name] of [
        [String(editor.id), "Text"],
        [editor.id, "Number"],
      ]) {
        const answer = await change(editor, id, { name });

        expect(answer.results[0]?.error, answer.out).toBeUndefined();
        expect((await site.stored("users", editor.id)).name).toBe(name);
      }
    });

    it("leaves its secrets and logins out of the model and of the stored change", async () => {
      const editor = await site.person("editor");

      await site.payload.update({
        collection: "users",
        id: editor.id,
        data: { twoFactor: { seed: "SEED-1", backupCodes: "CODE-1" } },
      });
      const { sessions } = await site.stored("users", editor.id);

      expect(sessions).toHaveLength(1);
      const conversationId = randomUUID();
      const answer = await change(editor, editor.id, { name: "New" }, conversationId);
      const read = await site.chat(editor, [
        ["readDocument", { collection: "users", id: editor.id }],
        ["listDocuments", { collection: "users", fields: ["name", "sessions"] }],
      ]);
      const [row] = await rowsOf(conversationId);

      expect(row.after).toMatchObject({ name: "New" });
      expect(row.full).toBeNull();
      expect(JSON.stringify([row, answer.results, read.results])).not.toContain(sessions[0].id);
      expect(JSON.stringify(row)).not.toContain("CODE-1");
      expect((await site.stored("users", editor.id)).twoFactor).toMatchObject({
        seed: "SEED-1",
        backupCodes: "CODE-1",
      });
    });
  });

  it("brings back the hidden values of two edits of one chat", async () => {
    const people = [{ person: "Ann" }];
    const page = await site.add("pages", {
      title: "P",
      meta: { description: "old", contacts: people },
      layout: [
        { blockType: "card", label: "first", cost: "7" },
        { blockType: "card", label: "second", cost: "8" },
      ],
    });
    const target = { collection: "pages", id: page.id };
    const editor = await site.person("editor");
    const conversationId = randomUUID();
    const [first, second] = page.layout;
    const remove = (id: string) =>
      site.chat(editor, [["editContent", { ...target, instruction: "remove it" }]], {
        conversationId,
        inner: [
          ["declareOutcome", { criteria: [{ type: "itemRemoved", path: `layout[${id}]` }] }],
          ["removeItem", { path: "layout", id }],
          ["finishEdit", { summary: "done" }],
        ],
      });

    // The first edit does not touch the blocks, so only the second one can keep their values.
    await site.edit(editor, target, { "meta.description": "new" }, { conversationId });
    await remove(first.id);
    await remove(second.id);
    expect((await site.stored("pages", page.id)).layout).toHaveLength(0);
    const answer = await site.post(editor, "/content-agent/discard", {
      conversationId,
      documents: [target],
    });

    expect((await answer.json()).results[0].status).toBe("restored");
    expect(await site.stored("pages", page.id)).toMatchObject({
      meta: { description: "old", contacts: people },
      layout: [
        { label: "first", cost: "7" },
        { label: "second", cost: "8" },
      ],
    });
    const { changesets } = await site.memory();

    // The change is over, so nothing keeps the hidden values any more.
    expect((await changesets.listStored(conversationId)).map(({ full }) => full)).toEqual([null]);
  });

  it("keeps the secret of a written group encrypted, and a discard after a publish brings it back", async () => {
    const page = await site.add("pages", {
      title: "P",
      layout: [{ blockType: "card", label: "first", cost: "SECRET-7" }],
    });
    const target = { collection: "pages", id: page.id };
    const editor = await site.person("editor");
    const conversationId = randomUUID();
    const path = `layout[${page.layout[0].id}]`;

    await site.chat(editor, [["editContent", { ...target, instruction: "remove it" }]], {
      conversationId,
      inner: [
        ["declareOutcome", { criteria: [{ type: "itemRemoved", path }] }],
        ["removeItem", { path: "layout", id: page.layout[0].id }],
        ["finishEdit", { summary: "done" }],
      ],
    });
    const { changesets, db } = await site.memory();
    const { rows } = await db.query(
      "SELECT c::text AS stored FROM content_agent.ca_changesets c WHERE conversation_id = $1",
      [conversationId]
    );

    expect(rows).toHaveLength(1);
    expect((await changesets.listStored(conversationId))[0].full).toHaveProperty("layout");
    expect(JSON.stringify(rows)).not.toContain("SECRET-7");

    const discard = async () => {
      const documents = [target];
      const answer = await site.post(editor, "/content-agent/discard", {
        conversationId,
        documents,
      });

      return (await answer.json()).results[0];
    };

    await site.post(editor, "/content-agent/publish", { collection: "pages", ids: [page.id] });
    // With another secret of Payload the stored text gives no JSON.
    const decrypt = vi.spyOn(site.payload, "decrypt").mockReturnValue("\u0007x");
    const refused = await discard();

    decrypt.mockRestore();
    expect(refused).toMatchObject({ status: "failed", error: expect.stringContaining("secret") });
    expect((await discard()).status).toBe("restored");
    expect((await site.stored("pages", page.id)).layout).toMatchObject([
      { label: "first", cost: "SECRET-7" },
    ]);
  });

  it("translates a text into a locale that has none, and a discard empties it again", async () => {
    const editor = await site.person("editor");

    for (const who of [editor, await site.person("admin")]) {
      const story = richBody("green tea");
      const block = story.root.children[0].fields?.id;
      const { id } = await site.add("dossiers", { title: "Tea", story });
      const target = { collection: "dossiers", id };
      const conversationId = randomUUID();
      const translate = (words: string) =>
        site.chat(who, [["translateContent", { ...target, to: "es" }]], {
          conversationId,
          inner: [
            ["setValues", { edits: [{ ref: `story[${block}].words`, value: words }] }],
            ["finishEdit", { summary: "done" }],
          ],
        });
      const inSpanish = async () =>
        JSON.stringify((await site.stored(target.collection, id, "es")).story);

      for (const words of ["hoja verde", "hoja nueva"]) {
        const { out } = await translate(words);

        expect(await inSpanish(), out).toContain(words);
      }

      const answer = await site.post(who, "/content-agent/discard", {
        conversationId,
        documents: [target],
      });

      expect((await answer.json()).results[0]).toMatchObject({ status: "restored", locale: "es" });
      expect(await inSpanish()).not.toContain("hoja");
      expect(JSON.stringify((await site.stored(target.collection, id)).story)).toContain(
        "green tea"
      );
    }
  });

  it.each(["Asia/Tokyo", "America/New_York"])(
    "finds the documents of one day in %s",
    async (timeZone) => {
      const { note } = todayOf(timeZone, new Date("2020-06-10T12:00:00Z"));
      const [, start, end] = /today is from (\S+) to before (\S+)\.$/u.exec(note)!;
      const at = (moment: string, minutes: number) =>
        new Date(new Date(moment).getTime() + minutes * 60_000).toISOString();
      const made = async (title: string, createdAt: string) =>
        site.add("reports", { title: `${timeZone} ${title}`, createdAt });

      await made("day before", at(start, -1));
      await made("first", at(start, 1));
      await made("last", at(end, -1));
      await made("day after", at(end, 1));
      const where = {
        and: [
          { title: { contains: timeZone } },
          { createdAt: { greater_than_equal: start } },
          { createdAt: { less_than: end } },
        ],
      };
      const { results } = await site.chat(await site.person("editor"), [
        [
          "listDocuments",
          { collection: "reports", where: JSON.stringify(where), fields: ["title"] },
        ],
      ]);

      expect(JSON.stringify(results[0])).toContain(`${timeZone} first`);
      expect(JSON.stringify(results[0])).toContain(`${timeZone} last`);
      expect(JSON.stringify(results[0])).not.toMatch(/day (before|after)/u);
    }
  );

  it("publishes with an id from the list of changes, which is a text", async () => {
    const editor = await site.person("editor");
    const { id } = await site.payload.create({
      collection: "own-notes",
      data: { title: "Mine", owner: editor.id, _status: "draft" },
    });
    const answer = await site.post(editor, "/content-agent/publish", {
      collection: "own-notes",
      ids: [String(id)],
    });

    expect(await answer.json()).toMatchObject({ published: 1, failed: 0 });
  });

  it("creates two documents from rows with the ids of another one", async () => {
    const source = await site.add("reports", { title: "S", rows: [{ label: "x" }] });
    const data = { title: "N", rows: source.rows, mood: "calm" };
    const { results } = await site.chat(await site.person("admin"), [
      ["createDocument", { collection: "reports", data }],
      ["createDocument", { collection: "reports", data }],
    ]);

    for (const result of results) expect(result.error).toBeUndefined();
    expect((await site.stored("reports", source.id)).rows).toMatchObject([{ label: "x" }]);
  });
});

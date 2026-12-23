// What a person can do through the chat, on a real Payload. See `realPayload/site.ts`.
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { loadUserAccess } from "../src/agent/access/userAccess.js";
import { duringWriteCall, newWriteCall } from "../src/agent/access/writeCall.js";
import { introspectSchema } from "../src/schema/introspector.js";
import { ADMIN_URL, KEY, startSite } from "./realPayload/site.js";
import type { Person, Site } from "./realPayload/site.js";
import { richBody } from "./realPayload/schema.js";

const block = (doc: any) => doc.root.children.find(({ type }: any) => type === "block").fields;

describe.skipIf(!ADMIN_URL)("the chat on a real Payload", () => {
  let site: Site;

  beforeAll(async () => {
    site = await startSite();
  }, 90_000);
  afterAll(() => site?.close());

  const update = async (who: Person, collection: string, id: unknown, data: object, more = {}) =>
    (await site.chat(who, [["updateDocument", { collection, id, data, ...more }]])).results[0];

  describe("two roles", () => {
    it("changes a document for the admin and not for the editor", async () => {
      const post = await site.add("posts", { title: "Old" });
      const refused = await update(await site.person("editor"), "posts", post.id, { title: "New" });

      expect(refused.error).toContain('may not update collection "posts"');
      expect(refused.error).toContain("They may update:");
      expect((await site.stored("posts", post.id)).title).toBe("Old");
      const done = await update(await site.person("admin"), "posts", post.id, { title: "New" });

      expect(done.error).toBeUndefined();
      expect((await site.stored("posts", post.id)).title).toBe("New");
    });

    it("creates a document for the admin and not for the editor", async () => {
      const create = async (who: Person) =>
        (
          await site.chat(who, [
            ["createDocument", { collection: "posts", data: { title: "Made" } }],
          ])
        ).results[0];
      const count = async () =>
        (await site.payload.count({ collection: "posts", where: { title: { equals: "Made" } } }))
          .totalDocs;

      expect((await create(await site.person("editor"))).error).toContain("may not create");
      expect(await count()).toBe(0);
      expect((await create(await site.person("admin"))).ok).toBe(true);
      expect(await count()).toBe(1);
    });

    it("creates a document when the model gives a new row an id", async () => {
      const data = { title: "N", rows: [{ id: "a1", label: "x" }] };

      for (const role of ["admin", "editor"] as const) {
        const { results } = await site.chat(await site.person(role), [
          ["createDocument", { collection: "reports", data }],
        ]);

        expect(results[0].error).toBeUndefined();
        expect(results[0].doc.rows).toMatchObject([{ label: "x" }]);
      }
    });

    it("changes a global for the admin and not for the editor", async () => {
      const save = async (who: Person) =>
        (await site.chat(who, [["updateDocument", { global: "billing", data: { plan: "gold" } }]]))
          .results[0];

      expect((await save(await site.person("editor"))).error).toContain("may not update");
      expect((await site.storedGlobal("billing")).plan).not.toBe("gold");
      expect((await save(await site.person("admin"))).error).toBeUndefined();
      expect((await site.storedGlobal("billing")).plan).toBe("gold");
    });

    it("keeps a closed collection and global out of what the model gets", async () => {
      const secret = await site.add("secrets", { title: "The plan" });
      const read = ["readDocument", { collection: "secrets", id: secret.id }] as [string, unknown];
      const editor = await site.chat(await site.person("editor"), [read]);

      // A relationship field of an open collection still names the slug that it points to.
      expect(editor.sent.replaceAll("→ secrets", "")).not.toMatch(/secrets|vault/iu);
      expect(JSON.stringify(editor.results)).not.toContain("The plan");
      const admin = await site.chat(await site.person("admin"), [read]);

      expect(admin.sent).toContain("secrets");
      expect(admin.sent).toContain("vault");
      expect(JSON.stringify(admin.results)).toContain("The plan");
    });

    it("tells an admin nothing about limits", async () => {
      const { sent } = await site.chat(await site.person("admin"), []);

      expect(sent).not.toContain("What This Person May Do");
      expect(sent).toContain("the same for every person in this chat");
      // Payload itself and the hooks of the site close some fields for everybody.
      expect(sent).toMatch(/- sessions \(array\)\\*n/u);
      expect(sent).toContain("editedBy");
      expect(sent).not.toMatch(
        /may not set it|hidden from this person|(?:editedBy|author)[^-]*readOnly/u
      );
    });
  });

  describe("a call runs as the person", () => {
    it("obeys a rule in a hook", async () => {
      const product = await site.add("products", { title: "Lamp", price: 10, tier: "basic" });
      const refused = await update(await site.person("editor"), "products", product.id, {
        price: 1,
      });

      expect(JSON.stringify(refused)).toContain("Only an admin changes the price.");
      expect((await site.stored("products", product.id)).price).toBe(10);
      await update(await site.person("admin"), "products", product.id, { price: 1 });
      expect((await site.stored("products", product.id)).price).toBe(1);
    });

    it("lets a hook write the author", async () => {
      const editor = await site.person("editor");
      const { results } = await site.chat(editor, [
        ["createDocument", { collection: "products", data: { title: "Chair" } }],
      ]);

      expect(results[0]).toMatchObject({ ok: true });
      const stored = await site.stored("products", results[0].id);

      expect(stored).toMatchObject({ title: "Chair", author: editor.user.email, tier: "basic" });
    });

    it("opens a document by its newest draft", async () => {
      const editor = await site.person("editor");
      const task = await site.add("tasks", { title: "Call", assignee: site.keyOwner.id });

      await site.payload.update({
        collection: "tasks",
        id: task.id,
        draft: true,
        data: { assignee: editor.id, _status: "draft" },
      });
      expect((await update(editor, "tasks", task.id, { title: "Mine" })).error).toBeUndefined();
      expect((await site.stored("tasks", task.id)).title).toBe("Mine");
      const other = await site.add("tasks", { title: "Not mine", assignee: site.keyOwner.id });

      expect((await update(editor, "tasks", other.id, { title: "X" })).error).toContain(
        "may not update document"
      );
    });

    it("opens the own profile, and not another one or the own role", async () => {
      const editor = await site.person("editor");
      const { results } = await site.chat(editor, [
        ["readDocument", { collection: "users", id: String(editor.id) }],
        ["readDocument", { collection: "users", id: String(site.keyOwner.id) }],
      ]);

      expect(JSON.stringify(results[0])).toContain(`editor`);
      expect(JSON.stringify(results[1])).not.toContain("admin1@example.com");
      const role = await update(editor, "users", editor.id, { role: "admin" });

      expect(role.error).toContain('"role"');
      expect((await site.payload.findByID({ collection: "users", id: editor.id })).role).toBe(
        "editor"
      );
    });

    it("hides the value of a closed document behind a virtual field and a filter", async () => {
      const secret = await site.add("secrets", { title: "Merger" });
      const note = await site.add("team-notes", {
        title: "Note",
        team: "north",
        link: secret.id,
      });
      const editor = await site.person("editor");
      const { results } = await site.chat(editor, [
        ["readDocument", { collection: "team-notes", id: note.id }],
        [
          "listDocuments",
          { collection: "team-notes", where: '{"link.title":{"equals":"Merger"}}' },
        ],
      ]);

      expect(JSON.stringify(results[0])).toContain("Note");
      expect(JSON.stringify(results[0])).not.toContain("Merger");
      expect(JSON.stringify(results[1])).not.toContain('"title":"Note"');
    });

    it("keeps two people apart who write at the same time", async () => {
      const people = await Promise.all(
        ["a", "b", "c", "d"].map(async (team) => site.person("editor", team))
      );
      const created = await Promise.all(
        people.map((who, at) =>
          site.payload.create({
            collection: "tasks",
            data: { title: `task ${at}`, assignee: who.id, _status: "published" },
          })
        )
      );

      await Promise.all(
        people.map((who, at) =>
          site.chat(
            who,
            // Each person tries every document. Only the own one is open.
            created.map(({ id }) => [
              "updateDocument",
              { collection: "tasks", id, data: { title: `by ${at}` } },
            ])
          )
        )
      );
      const titles = await Promise.all(
        created.map(async ({ id }) => (await site.stored("tasks", id)).title)
      );

      expect(titles).toEqual(["by 0", "by 1", "by 2", "by 3"]);
    });
  });

  describe("a value that the person cannot see", () => {
    const people = [{ person: "Ann" }, { person: "Bob" }];
    const names = (rows: any[]) => rows.map(({ person }) => person);

    it("stays in a group, a tab and a block", async () => {
      const page = await site.add("pages", {
        title: "Page",
        meta: { description: "old", contacts: people },
        seo: { heading: "old", partners: people },
        layout: [
          {
            blockType: "card",
            label: "old",
            cost: "7",
            tone: "calm",
            people,
            pricing: { shown: "s", margin: "m" },
          },
          { blockType: "card", label: "second", cost: "8", tone: "loud", people },
        ],
      });
      const editor = await site.person("editor");
      const [first] = page.layout;
      const { results } = await site.edit(
        editor,
        { collection: "pages", id: page.id },
        {
          "meta.description": "new",
          "seo.heading": "new",
          [`layout[${first.id}].label`]: "new",
        }
      );

      expect(results[0].error).toBeUndefined();
      const stored = await site.stored("pages", page.id);

      expect([stored.meta.description, stored.seo.heading, stored.layout[0].label]).toEqual([
        "new",
        "new",
        "new",
      ]);
      expect(names(stored.meta.contacts)).toEqual(["Ann", "Bob"]);
      expect(names(stored.seo.partners)).toEqual(["Ann", "Bob"]);
      expect(names(stored.layout[0].people)).toEqual(["Ann", "Bob"]);
      expect(stored.layout[0]).toMatchObject({ cost: "7", pricing: { shown: "s", margin: "m" } });
      expect(stored.layout[1]).toMatchObject({ cost: "8", label: "second" });
    });

    const card = (label: string, more = {}) => ({ blockType: "card", label, cost: "7", ...more });

    it("stays in a rich text inside a block, also when the Local API writes", async () => {
      const body = richBody("words", { margin: "secret", sealed: "closed", campaign: "spring" });
      const page = await site.add("pages", { title: "P", layout: [card("old", { body })] });
      const [{ id }] = page.layout;
      const editor = await site.person("editor");
      const target = { collection: "pages", id: page.id };
      const label = await site.edit(editor, target, { [`layout[${id}].label`]: "new" });

      expect(label.results[0].error).toBeUndefined();
      const words = `layout[${id}].body[${block(body).id}].words`;

      expect(
        (await site.edit(editor, target, { [words]: "other" })).results[0].error
      ).toBeUndefined();
      const [stored] = (await site.stored("pages", page.id)).layout;

      expect(stored).toMatchObject({ label: "new", cost: "7" });
      expect(block(stored.body)).toMatchObject({
        words: "other",
        margin: "secret",
        sealed: "closed",
      });
      expect(JSON.stringify(stored.body)).toContain('"campaign":"spring"');
    });

    it("stays in a global", async () => {
      await site.payload.updateGlobal({
        slug: "site",
        data: {
          name: "old",
          footer: { line: "old", contacts: people },
          body: richBody("words", { margin: "secret" }),
          _status: "published",
        },
      });
      const editor = await site.person("editor");
      const { results } = await site.edit(
        editor,
        { global: "site" },
        {
          "footer.line": "new",
          [`body[${block(richBody("")).id}].words`]: "other",
        }
      );

      expect(results[0].error).toBeUndefined();
      const stored = await site.storedGlobal("site");

      expect(stored.footer.line).toBe("new");
      expect(names(stored.footer.contacts)).toEqual(["Ann", "Bob"]);
      expect(block(stored.body)).toMatchObject({ words: "other", margin: "secret" });
    });

    it("is not replaced, and does not read as empty", async () => {
      const product = await site.add("products", { title: "T", flags: ["late payer"] });
      const editor = await site.person("editor");
      const target = { collection: "products", id: product.id };

      for (const flags of [["vip"], []]) {
        const { error } = await update(editor, "products", product.id, { flags });

        expect(error).toContain('"flags"');
        expect(error).toContain("hidden");
      }

      const { sent, results } = await site.chat(editor, [
        ["readDocument", { ...target, path: "flags" }],
        ["readDocument", target],
        ["listDocuments", { collection: "products", fields: ["title", "flags"] }],
      ]);

      expect(sent).toMatch(/flags \(text\)[^-]*hidden from this person/u);
      expect(sent).toContain("risk (text");
      expect(sent).not.toContain("risk not checked");
      expect(results[0].value).toContain("hidden from this person");
      expect(results[1].hiddenFields).toContain("flags");
      expect(results[2].docs[0].flags).toContain("hidden from this person");
      expect(JSON.stringify(results)).not.toContain("late payer");
      expect((await site.stored("products", product.id)).flags).toEqual(["late payer"]);
    });

    it("comes back with a discard and stays out of the review", async () => {
      const page = await site.add("pages", {
        title: "P",
        layout: [
          card("first", { people, pricing: { shown: "s", margin: "m" } }),
          card("second", { body: richBody("words", { margin: "secret", sealed: "closed" }) }),
        ],
      });
      const [first, second] = page.layout;
      const editor = await site.person("editor");
      const target = { collection: "pages", id: page.id };
      const conversationId = randomUUID();
      const words = `layout[${second.id}].body[${block(second.body).id}].words`;
      const { results } = await site.chat(
        editor,
        [["editContent", { ...target, instruction: "remove the first card" }]],
        {
          conversationId,
          inner: [
            [
              "declareOutcome",
              { criteria: [{ type: "itemRemoved", path: `layout[${first.id}]` }] },
            ],
            ["removeItem", { path: "layout", id: first.id }],
            ["setValues", { edits: [{ ref: words, value: "other" }] }],
            ["finishEdit", { summary: "done" }],
          ],
        }
      );

      expect(results[0].error).toBeUndefined();
      expect((await site.stored("pages", page.id)).layout).toHaveLength(1);
      const changes = await site.get(
        editor,
        `/content-agent/changes?conversationId=${conversationId}`
      );

      expect(changes).not.toContain("secret");
      const discarded = await site.post(editor, "/content-agent/discard", {
        conversationId,
        documents: [target],
      });
      const answer = await discarded.text();

      expect(JSON.parse(answer).results[0].status).toBe("restored");
      expect(answer).not.toContain("secret");
      const stored = await site.stored("pages", page.id);

      expect(stored.layout[0]).toMatchObject({
        label: "first",
        cost: "7",
        pricing: { shown: "s", margin: "m" },
      });
      expect(names(stored.layout[0].people)).toEqual(["Ann", "Bob"]);
      expect(block(stored.layout[1].body)).toMatchObject({
        words: "words",
        margin: "secret",
        sealed: "closed",
      });
    });
  });

  it("does not discard a change of a document that is closed by now", async () => {
    const editor = await site.person("editor");
    const conversationId = randomUUID();
    const task = await site.add("tasks", { title: "Call", assignee: editor.id });
    const target = { collection: "tasks", id: task.id };
    const data = { title: "Mine" };

    await site.chat(editor, [["updateDocument", { ...target, data }]], { conversationId });
    // Published: Payload also opens a document by the rule on its live version.
    await site.payload.update({
      ...target,
      data: { ...data, assignee: site.keyOwner.id, _status: "published" },
    });
    const answer = await site.post(editor, "/content-agent/discard", {
      conversationId,
      documents: [target],
      force: true,
    });

    expect((await answer.json()).results[0].status).toBe("failed");
    expect((await site.stored("tasks", task.id)).title).toBe("Mine");
  });

  describe.each(["editor", "admin"] as const)("links in a text: %s", (role) => {
    const link = (label: string, id?: string) => ({
      type: "link",
      version: 3,
      ...(id ? { id } : {}),
      fields: { linkType: "custom", url: `https://e.example/${label}`, newTab: false },
      children: [{ type: "text", version: 1, text: label }],
    });
    const words = (text: string) => ({ type: "text", version: 1, text });
    const paragraph = (...children: object[]) => ({ type: "paragraph", version: 1, children });
    const textOf = (...children: object[]) => ({
      root: { type: "root", version: 1, format: "", indent: 0, direction: null, children },
    });
    const linksOf = (doc: any): any[] =>
      doc.body.root.children
        .flatMap(({ children }: any) => children)
        .filter(({ type }: any) => type === "link")
        .map(({ fields }: any) => fields);
    const urls = (doc: any) => linksOf(doc).map(({ url }) => url.split("/").at(-1));

    it.each([
      ["without ids", undefined],
      ["with one id for all", "65a1b2c3d4e5f60718293a4c"],
    ])("keep their addresses in an edit next to them: %s", async (_name, id) => {
      const body = textOf(
        paragraph(link("a", id), words(" and "), link("b", id), words(" three "), link("c", id))
      );

      linksOf({ body }).forEach((fields, index) => {
        fields.campaign = `spring ${index}`;
      });
      const product = await site.add("products", { title: "T", body });
      const { results } = await site.chat(await site.person(role), [
        [
          "findReplaceContent",
          { collection: "products", ids: [product.id], find: "three", replace: "four" },
        ],
      ]);

      expect(results[0].errors).toBe(0);
      const stored = await site.stored("products", product.id);

      expect(JSON.stringify(stored.body)).toContain("four");
      expect(urls(stored)).toEqual(["a", "b", "c"]);
      expect(linksOf(stored).map(({ campaign }) => campaign)).toEqual([
        "spring 0",
        "spring 1",
        "spring 2",
      ]);
    });

    it.each([
      ["without ids", undefined],
      ["with one id for all", "65a1b2c3d4e5f60718293a4c"],
    ])("come back with their addresses in a discard: %s", async (_name, id) => {
      const texts = [
        paragraph(link("a", id)),
        paragraph(link("b", id)),
        paragraph(link("c", id), words(" three")),
      ];
      const product = await site.add("products", { title: "T", body: textOf(...texts) });
      const target = { collection: "products", id: product.id };
      const who = await site.person(role);
      const conversationId = randomUUID();

      await site.chat(
        who,
        [
          [
            "findReplaceContent",
            { collection: "products", ids: [product.id], find: "three", replace: "four" },
          ],
        ],
        { conversationId }
      );
      const { _status, ...changed } = await site.stored("products", product.id);
      const [first, , last] = changed.body.root.children;

      // Somebody takes the second link out, so the discard brings a whole row back.
      await site.payload.update({
        ...target,
        draft: true,
        data: { ...changed, body: textOf(first, last), _status: "draft" },
      });
      const answer = await site.post(who, "/content-agent/discard", {
        conversationId,
        documents: [target],
        force: true,
      });

      expect((await answer.json()).results[0].status).toBe("restored");
      expect(urls(await site.stored("products", product.id))).toEqual(["a", "b", "c"]);
    });
  });

  it("shows no history of a document that the person cannot read", async () => {
    const note = await site.add("team-notes", { title: "South plan", team: "south" });
    const call = [
      ["readDocument", { collection: "team-notes", id: note.id, view: "history" }],
    ] as Array<[string, unknown]>;
    const editor = (await site.chat(await site.person("editor"), call)).results[0];

    expect(editor.error).toBeDefined();
    expect(JSON.stringify(editor)).not.toContain("South plan");
    const admin = (await site.chat(await site.person("admin"), call)).results[0];

    expect(admin.totalVersions).toBe(1);
  });

  it.each(["editor", "admin"] as const)(
    "discards the rest of a change when a field is closed: %s",
    async (role) => {
      const who = await site.person(role);
      const conversationId = randomUUID();
      const { id, rows } = await site.add("reports", {
        title: "Old",
        rows: [
          { label: "a", code: "A1", origin: "import" },
          { label: "b", code: "B2", origin: "import" },
        ],
      });
      const target = { collection: "reports", id };

      // The record of this tool holds the new value of the hook, so the discard meets it.
      await site.chat(who, [["updateDocument", { ...target, data: { title: "New" } }]], {
        conversationId,
      });
      await site.chat(who, [["editContent", { ...target, instruction: "shorten" }]], {
        conversationId,
        inner: [
          ["declareOutcome", { criteria: [{ type: "itemRemoved", path: `rows[${rows[0].id}]` }] }],
          ["removeItem", { path: "rows", id: rows[0].id }],
          ["finishEdit", { summary: "done" }],
        ],
      });
      expect(await site.stored("reports", id)).toMatchObject({ title: "New", rows: [{}] });
      const answer = await site.post(who, "/content-agent/discard", {
        conversationId,
        documents: [target],
      });
      const [result] = (await answer.json()).results;

      expect(result.status).toBe("restored");
      expect(result.restored).not.toContain("editedBy");
      const stored = await site.stored("reports", id);

      expect(stored.title).toBe("Old");
      expect(stored.rows).toMatchObject([
        { code: "A1", origin: "import" },
        { code: "B2", origin: "import" },
      ]);
    }
  );

  it("discards the rest of a change when the document closes a field", async () => {
    const editor = await site.person("editor");
    const conversationId = randomUUID();
    const { id } = await site.add("minutes", { title: "Old" });
    const target = { collection: "minutes", id };

    await site.chat(editor, [["updateDocument", { ...target, data: { title: "New" } }]], {
      conversationId,
    });
    const answer = await site.post(editor, "/content-agent/discard", {
      conversationId,
      documents: [target],
    });

    const [{ status, restored }] = (await answer.json()).results;

    expect(status).toBe("restored");
    expect(restored).toContain("title");
    expect(restored).not.toContain("savedBy");
    expect((await site.stored("minutes", id)).title).toBe("Old");
  });

  it("saves a new type in a JSON field next to a hidden field", async () => {
    const { id } = await site.add("products", {
      title: "T",
      limits: { rules: { max: "3" }, secret: "s" },
    });
    const { error } = await update(await site.person("editor"), "products", id, {
      limits: { rules: { max: 3 } },
    });

    expect(error).toBeUndefined();
    expect((await site.stored("products", id)).limits).toMatchObject({
      rules: { max: 3 },
      secret: "s",
    });
  });

  it("keeps no login data for a discard", async () => {
    const admin = await site.person("admin");
    const other = await site.person("editor");
    const { payload } = site;
    const access = await loadUserAccess({
      payload,
      user: { ...admin.user, id: admin.id as number, collection: "users" },
      schema: introspectSchema(payload.config),
    });

    const kept = async (collection: string, id: unknown, data: Record<string, unknown>) => {
      const call = newWriteCall(data);
      const write = { id: id as number, data };
      const fitted = await duringWriteCall(call, () =>
        access.fitWrite("update", { collection }, write)
      );

      expect(fitted).not.toHaveProperty("refused");

      return JSON.stringify([...call.documents.values()]);
    };

    expect(await kept("users", other.id, { team: "south" })).not.toMatch(/salt|hash|sessions/u);
  });

  it("says that a copy and a missing link can come from the limits of the person", async () => {
    const { id } = await site.add("products", { title: "Lamp", flags: ["late payer"] });
    const calls = [
      ["cloneDocument", { collection: "products", sourceId: id, data: { title: "Lamp 2" } }],
      ["checkLinks", { collection: "posts" }],
    ] as Array<[string, unknown]>;
    const [copy, links] = (await site.chat(await site.person("editor"), calls)).results;

    expect(copy.notCopied).toContain("flags");
    expect(links.limit).toContain("may");
    const admin = (await site.chat(await site.person("admin"), calls)).results;

    expect(admin[0].ok).toBe(true);
    expect(admin[0].notCopied).toBeUndefined();
    expect((await site.stored("products", admin[0].id)).flags).toEqual(["late payer"]);
    expect(admin[1].limit).toBeUndefined();
  });

  describe("a field that the person may not set", () => {
    it("refuses the write when the model sent the field", async () => {
      const product = await site.add("products", { title: "T", rating: "A" });
      const editor = await site.person("editor");
      const { error } = await update(editor, "products", product.id, { title: "New", rating: "B" });

      expect(error).toContain('may not set "rating"');
      expect(await site.stored("products", product.id)).toMatchObject({ title: "T", rating: "A" });
    });

    it.each(["admin", "editor"] as const)("does not stop a clone by the %s", async (role) => {
      const product = await site.add("products", { title: "Source", rating: "A", tier: "gold" });
      const who = await site.person(role);
      const { results } = await site.chat(who, [
        [
          "cloneDocument",
          { collection: "products", sourceId: product.id, data: { title: "Copy" } },
        ],
      ]);

      expect(results[0]).toMatchObject({ ok: true });
      expect(await site.stored("products", results[0].id)).toMatchObject({
        title: "Copy",
        author: who.user.email,
        rating: role === "admin" ? "A" : null,
        tier: role === "admin" ? "gold" : "basic",
      });
      if (role === "editor") expect(results[0].accessNote ?? results[0]).toContain("tier");
    });

    it("does not stop a copy of a block", async () => {
      const source = await site.add("pages", {
        title: "Source",
        layout: [{ blockType: "card", label: "one", pricing: { shown: "s" } }],
      });
      const page = await site.add("pages", { title: "Page" });
      const { results } = await site.chat(await site.person("editor"), [
        [
          "copyBlock",
          {
            toCollection: "pages",
            toId: String(page.id),
            blocks: [
              { fromCollection: "pages", fromId: String(source.id), blockId: source.layout[0].id },
            ],
          },
        ],
      ]);

      expect(results[0].error).toBeUndefined();
      expect(results[0].accessNote).toContain("pricing");
      expect(results[0].notCopied).toContain("cost");
      const [copy] = (await site.stored("pages", page.id)).layout;

      expect(copy.label).toBe("one");
      expect(copy.pricing?.shown ?? null).toBeNull();
    });

    it("stays as it is in a find and replace", async () => {
      const product = await site.add("products", {
        title: "blue lamp",
        rating: "blue",
        rows: [{ label: "blue", code: "blue", cost: "blue" }],
      });
      const { results } = await site.chat(await site.person("editor"), [
        [
          "findReplaceContent",
          { collection: "products", ids: [product.id], find: "blue", replace: "red" },
        ],
      ]);

      expect(results[0].error).toBeUndefined();
      expect(await site.stored("products", product.id)).toMatchObject({
        title: "red lamp",
        rating: "blue",
        rows: [{ label: "red", code: "blue", cost: "blue" }],
      });
    });
  });

  describe("a rule that reads the request", () => {
    it("can pass the request on to a query", async () => {
      const ledger = await site.add("ledgers", { title: "Books" });
      const notice = await site.add("notices", { title: "Open", note: "secret note" });
      const admin = await site.person("admin");
      const editor = await site.person("editor");
      const forAdmin = await site.chat(admin, [
        ["readDocument", { collection: "ledgers", id: ledger.id }],
        ["updateDocument", { collection: "notices", id: notice.id, data: { title: "New" } }],
      ]);

      expect(forAdmin.sent).toContain("ledgers");
      expect(forAdmin.sent).not.toContain("What This Person May Do");
      expect(JSON.stringify(forAdmin.results[0])).toContain("Books");
      expect(forAdmin.results[1].error).toBeUndefined();
      const forEditor = await site.chat(editor, [
        ["readDocument", { collection: "notices", id: notice.id }],
        ["updateDocument", { collection: "notices", id: notice.id, data: { title: "X" } }],
      ]);

      expect(forEditor.sent).not.toContain("ledgers");
      expect(forEditor.results[0].hiddenFields).toContain("note");
      expect(forEditor.results[1].error).toContain("notices");
    });

    it("opens one language", async () => {
      const doc = await site.add("translations", { title: "Hello" });
      const editor = await site.person("editor");
      const inSpanish = await update(
        editor,
        "translations",
        doc.id,
        { title: "Hola" },
        { locale: "es" }
      );

      expect(inSpanish.error).toBeUndefined();
      expect((await update(editor, "translations", doc.id, { title: "Hi" })).error).toContain(
        "may not update"
      );
      expect((await site.stored("translations", doc.id, "es")).title).toBe("Hola");
      expect((await site.stored("translations", doc.id)).title).toBe("Hello");
    });

    it("finds the cookie of the person", async () => {
      const doc = await site.add("tenant-docs", { title: "Old", tenant: "acme" });
      const editor = await site.person("editor");
      const call = async (Cookie: string) =>
        site.chat(
          editor,
          [["updateDocument", { collection: "tenant-docs", id: doc.id, data: { title: Cookie } }]],
          { headers: { Cookie } }
        );

      expect((await call("tenant=other")).results[0].error).toBeDefined();
      expect((await call("tenant=acme")).results[0].error).toBeUndefined();
      expect((await site.stored("tenant-docs", doc.id)).title).toBe("tenant=acme");
    });

    it("does not take the chat for the Local API", async () => {
      const doc = await site.add("kiosk", { title: "Inside" });
      const { sent, results } = await site.chat(await site.person("editor"), [
        ["readDocument", { collection: "kiosk", id: doc.id }],
      ]);

      expect(sent).not.toContain("kiosk");
      expect(JSON.stringify(results)).not.toContain("Inside");
    });
  });

  it("closes a collection whose tool has an odd name", async () => {
    const editor = await site.chat(await site.person("editor"), []);
    const admin = await site.chat(await site.person("admin"), []);

    expect([...editor.tools, ...admin.tools].filter((name) => /ellar$/iu.test(name))).toEqual([]);
    expect(admin.sent).toContain("_cellar");
  });

  describe("the MCP endpoint", () => {
    const call = (headers: Record<string, string>) =>
      fetch(`${site.url}/api/mcp`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
          Authorization: `Bearer ${KEY}`,
          ...headers,
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      });

    it("refuses a call of the chat without a person", async () => {
      expect((await call({ "x-content-agent-chat": "1" })).ok).toBe(false);
      expect((await call({})).ok).toBe(true);
    });

    it("runs the init scan with the rights of the key", async () => {
      await site.payload.updateGlobal({ slug: "vault", data: { code: "x", _status: "published" } });
      const response = await site.post(await site.person("editor"), "/content-agent/init", {
        force: true,
      });
      const answer = await response.text();

      expect(response.status, answer).toBe(200);
    });

    it("reads a global for the scan without a flag of the key, whoever starts it", async () => {
      await site.payload.updateGlobal({ slug: "vault", data: { code: "x", _status: "published" } });
      await site.payload.update({
        collection: "payload-mcp-api-keys",
        where: {},
        data: { vault: { find: false, update: false } },
      });
      await site.post(await site.person("editor"), "/content-agent/init", { force: true });
      const { ltm } = await site.memory();
      const entries = await ltm.listAllWithShared("nobody");

      expect(entries.find(({ path }) => path.endsWith("/globals/vault"))?.body).toContain(
        "Has data"
      );
      // The prompt of a chat holds the shared entries only for a person who reads the whole site.
      const sentTo = async (role: "admin" | "editor") =>
        (await site.chat(await site.person(role), [], { conversationId: randomUUID() })).sent;

      expect(await sentTo("admin")).toMatch(/Globals: [^"]*Vault/iu);
      expect((await sentTo("editor")).replaceAll("→ secrets", "")).not.toMatch(/vault|secrets/iu);
    });
  });
});

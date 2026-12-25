import { gate } from "@focus-reactive/payload-plugin-guard";
import {
  type CollectionConfig,
  createLocalReq,
  getAccessResults,
  type Payload,
  type PayloadRequest,
  type TypedUser,
} from "payload";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { readPersonal } from "../../../../../packages/payload-plugin-admin-kit/dist/sidebar/personal.js";
import { visibleSidebar } from "../../../../../packages/payload-plugin-admin-kit/dist/sidebar/resolve.js";
import { type AdminKitBoot, bootAdminKit, withBody } from "./boot";

const PATH = "/admin-kit/sidebar";
const PREFERENCES = "payload-preferences";
const RECENT_KEPT = 50;
const TOO_LONG = "x".repeat(201);

const roleOf = (user: unknown) => (user as { role?: string } | null)?.role ?? "";

const titled: CollectionConfig = {
  slug: "notes",
  admin: { useAsTitle: "title" },
  fields: [{ name: "title", type: "text", localized: true }],
};

const collections: CollectionConfig[] = [
  titled,
  { ...titled, slug: "stories" },
  {
    ...titled,
    slug: "secrets",
    access: { read: ({ req }) => roleOf(req.user) === "admin" },
  },
  {
    ...titled,
    slug: "letters",
    fields: [...titled.fields, { name: "private", type: "checkbox" }],
    access: {
      read: ({ req }) => roleOf(req.user) === "admin" || { private: { not_equals: true } },
    },
  },
  { ...titled, slug: "unplaced" },
];

const sidebar = {
  sections: [
    {
      groups: [
        {
          label: "Content",
          entries: [
            { collection: "notes" },
            { collection: "stories" },
            { collection: "secrets" },
            { collection: "letters" },
          ],
        },
        { label: "Staff", roles: ["admin"], entries: [{ collection: "users" }] },
      ],
    },
  ],
};

type Personal = {
  readAt: number;
  pins: string[];
  recents: { collection: string; id: string; title: string; href: string }[];
};
type Row = { id: number; key: string; user: { value: unknown }; value: unknown };

let kit: AdminKitBoot;
let payload: Payload;
let editor: TypedUser;
let admin: TypedUser;
let reader: TypedUser;

const withRole = (user: TypedUser, role: string) => ({ ...user, role }) as TypedUser;

const handle = async (req: PayloadRequest) => {
  const endpoint = payload.config.endpoints.find(
    ({ path, method }) => path === PATH && method === "post"
  );
  if (!endpoint) {
    throw new Error(`the kit registered no post ${PATH}`);
  }
  const response = await endpoint.handler(req);
  return {
    status: response.status,
    body: (await response.json()) as Personal & { error?: string },
  };
};

const post = async (user: TypedUser | null, text: string, locale?: string) => {
  const req = user ? await kit.asUser(user) : await createLocalReq({}, payload);
  return handle(withBody(locale ? Object.assign(req, { locale }) : req, text));
};

const send = (user: TypedUser, intent: unknown, locale?: string) =>
  post(user, JSON.stringify(intent) ?? "", locale);

const pin = (user: TypedUser, collection: string) =>
  send(user, { intent: "pin", pin: `collection:${collection}` });

const unpin = (user: TypedUser, collection: string) =>
  send(user, { intent: "unpin", pin: `collection:${collection}` });

const open = async (user: TypedUser, collection: string, id: number | string, locale?: string) => {
  // Recents are ordered by updatedAt, which has millisecond precision.
  await new Promise((resolve) => {
    setTimeout(resolve, 3);
  });
  return send(user, { intent: "opened", collection, id: String(id) }, locale);
};

const read = async (user: TypedUser): Promise<Personal> => {
  const req = await kit.asUser(user);
  const options = payload.config.custom.adminKit;
  const sections = visibleSidebar({
    options,
    permissions: await getAccessResults({ req }),
    visibleEntities: {
      collections: payload.config.collections.map(({ slug }) => slug),
      globals: [],
    },
    roles: [roleOf(user)],
    openViews: new Set(),
  });
  return readPersonal(req, { options, sections });
};

const rowsOf = async (user?: TypedUser) => {
  const { docs } = await payload.find({
    collection: PREFERENCES,
    depth: 0,
    pagination: false,
    where: {
      and: [
        { key: { contains: "admin-kit-" } },
        ...(user ? [{ "user.value": { equals: user.id } }] : []),
      ],
    },
  });
  return docs as unknown as Row[];
};

const write = async (collection: string, data: Record<string, unknown>) => {
  const { id } = await payload.create({ collection: collection as never, data: data as never });
  return id as number;
};

const change = (collection: string, id: number, data: Record<string, unknown>, locale?: string) =>
  payload.update({
    collection: collection as never,
    id: id as never,
    data: data as never,
    ...(locale ? { locale: locale as never } : {}),
  });

const titles = ({ recents }: Personal) => recents.map(({ title }) => title);

beforeAll(async () => {
  kit = await bootAdminKit({
    collections,
    adminKit: { sidebar },
    localization: { locales: ["en", "de"], defaultLocale: "en", fallback: true },
    capabilities: {
      personalizeSidebar: gate(
        ({ req }) => req.user?.collection === "users" && roleOf(req.user) !== "reader"
      ),
    },
  });
  ({ payload } = kit);
  ({ editor, admin } = kit.users);
  reader = withRole(editor, "reader");
});

afterAll(async () => {
  await kit?.teardown();
});

beforeEach(async () => {
  await payload.delete({ collection: PREFERENCES, where: { key: { contains: "admin-kit-" } } });
});

describe("refusals", () => {
  const PIN = JSON.stringify({ intent: "pin", pin: "collection:stories" });

  afterEach(async () => {
    expect(await rowsOf()).toHaveLength(0);
  });

  it("refuses an anonymous request, another auth collection, and a user without the capability", async () => {
    expect((await post(null, PIN)).status).toBe(401);
    const customer = { ...editor, collection: "customers" } as TypedUser;
    expect((await post(customer, PIN)).status).toBe(403);
    expect((await post(reader, PIN)).status).toBe(403);
  });

  it("refuses an API key and an MCP call", async () => {
    for (const strategy of ["api-key", "mcp-api-key"]) {
      const caller = { ...editor, _strategy: strategy } as TypedUser;
      expect((await post(caller, PIN)).status, strategy).toBe(403);
    }
  });

  it("refuses a body that is not JSON, one that does not parse, and one that is too large", async () => {
    const plain = withBody(await kit.asUser(editor), PIN);
    plain.headers.set("content-type", "text/plain");
    expect((await handle(plain)).status).toBe(415);
    expect((await post(editor, "{ intent:")).status).toBe(400);
    expect((await send(editor, { intent: "pin", pin: "x".repeat(70_000) })).status).toBe(413);
  });

  it("refuses a malformed intent", async () => {
    const intents: unknown[] = [
      undefined,
      null,
      [],
      "pin",
      {},
      { intent: "flip", pin: "collection:notes" },
      { intent: "pin" },
      { intent: "pin", pin: "" },
      { intent: "pin", pin: 3 },
      { intent: "pin", pin: { contains: "collection" } },
      { intent: "pin", pin: TOO_LONG },
      { intent: "opened", collection: "notes" },
      { intent: "opened", collection: "notes", id: 1 },
      { intent: "opened", collection: "notes", id: TOO_LONG },
      { intent: "opened", collection: TOO_LONG, id: "1" },
    ];
    for (const intent of intents) {
      expect((await send(editor, intent)).status, JSON.stringify(intent)).toBe(400);
    }
  });

  it("refuses a pin outside the links the viewer sees", async () => {
    for (const slug of ["missing", "unplaced", "secrets", "users"]) {
      expect((await pin(editor, slug)).status, slug).toBe(400);
      expect((await unpin(editor, slug)).status, slug).toBe(400);
    }
  });

  it("answers 404 alike for a missing, forbidden or unplaced document, and tells nothing about it", async () => {
    const forbidden = {
      secrets: await write("secrets", { title: "Merger" }),
      letters: await write("letters", { title: "Merger", private: true }),
      unplaced: await write("unplaced", { title: "Merger" }),
      users: admin.id,
      [PREFERENCES]: 1,
      nowhere: 1,
    };
    const missing = await open(editor, "notes", 999_999);
    expect(missing.status).toBe(404);
    for (const [collection, id] of Object.entries(forbidden)) {
      expect(await open(editor, collection, id), collection).toEqual(missing);
    }
  });

  it("answers 404 for an id that is no number in a collection with numeric ids", async () => {
    await write("notes", { title: "First" });
    for (const id of ["abc", "1 OR 1=1", "1abc", "NaN", "../1"]) {
      expect((await open(editor, "notes", id)).status, id).toBe(404);
    }
  });
});

describe("pins", () => {
  it("starts with the first two links, keeps a default unpinned, and appends a new pin", async () => {
    expect((await read(editor)).pins).toEqual(["collection:notes", "collection:stories"]);

    const { status, body } = await unpin(editor, "notes");
    expect(status).toBe(200);
    expect(body.pins).toEqual(["collection:stories"]);
    expect((await read(editor)).pins).toEqual(["collection:stories"]);

    expect((await pin(editor, "letters")).body.pins).toEqual([
      "collection:stories",
      "collection:letters",
    ]);
    expect((await pin(editor, "notes")).body.pins).toEqual([
      "collection:stories",
      "collection:letters",
      "collection:notes",
    ]);
  });

  it("keeps the changes of two requests at once", async () => {
    const answers = await Promise.all([pin(editor, "letters"), unpin(editor, "notes")]);
    expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    expect((await read(editor)).pins).toEqual(["collection:stories", "collection:letters"]);
  });

  it("settles two first writes of the same pin on one row at the next change", async () => {
    await Promise.all([pin(editor, "letters"), pin(editor, "letters")]);
    expect((await read(editor)).pins).toContain("collection:letters");

    await unpin(editor, "letters");
    expect((await read(editor)).pins).not.toContain("collection:letters");
    expect(await rowsOf(editor)).toHaveLength(1);
  });

  it("hides a pin with the role that saw it, and shows it again with the role", async () => {
    await pin(admin, "secrets");
    await pin(admin, "users");
    const demoted = withRole(admin, "editor");
    expect((await read(demoted)).pins).toEqual(["collection:notes", "collection:stories"]);

    await unpin(demoted, "notes");
    expect((await read(admin)).pins).toEqual([
      "collection:stories",
      "collection:secrets",
      "collection:users",
    ]);
  });
});

describe("recent documents", () => {
  it("lists what the viewer opened, newest first, and moves a reopened document to the front", async () => {
    const note = await write("notes", { title: "Note" });
    const story = await write("stories", { title: "Story" });
    await open(editor, "notes", note);
    const { status, body } = await open(editor, "stories", story);

    expect(status).toBe(200);
    expect(body.recents).toEqual([
      {
        collection: "stories",
        id: String(story),
        title: "Story",
        href: `/admin/collections/stories/${story}`,
      },
      {
        collection: "notes",
        id: String(note),
        title: "Note",
        href: `/admin/collections/notes/${note}`,
      },
    ]);

    expect(titles((await open(editor, "notes", note)).body)).toEqual(["Note", "Story"]);
    expect(await rowsOf(editor)).toHaveLength(2);
  });

  it("stores no title, and shows the current one in the viewer's language", async () => {
    const note = await write("notes", { title: "Old name" });
    await open(editor, "notes", note);
    expect((await rowsOf(editor)).map(({ value }) => value)).toEqual([
      { collection: "notes", id: note },
    ]);

    await change("notes", note, { title: "New name" });
    await change("notes", note, { title: "Neuer Name" }, "de");
    expect(titles(await read(editor))).toEqual(["New name"]);
    expect(titles((await open(editor, "notes", note, "de")).body)).toEqual(["Neuer Name"]);
  });

  it("drops a deleted document", async () => {
    const gone = await write("notes", { title: "Gone" });
    await open(editor, "notes", gone);
    await open(editor, "notes", await write("notes", { title: "Left" }));
    await payload.delete({ collection: "notes" as never, id: gone as never });

    expect(titles(await read(editor))).toEqual(["Left"]);
  });

  it("drops what the viewer may no longer read, and brings it back with the access", async () => {
    const letter = await write("letters", { title: "Letter" });
    await open(admin, "secrets", await write("secrets", { title: "Secret" }));
    await open(admin, "letters", letter);
    await change("letters", letter, { private: true });
    const demoted = withRole(admin, "editor");

    expect(titles(await read(demoted))).toEqual([]);
    expect(titles(await read(admin))).toEqual(["Letter", "Secret"]);

    await change("letters", letter, { private: false });
    expect(titles(await read(demoted))).toEqual(["Letter"]);
  });

  it("shows nothing for rows written through Payload's own preferences API", async () => {
    const forged = {
      secrets: { collection: "secrets", id: await write("secrets", { title: "Merger" }) },
      unplaced: { collection: "unplaced", id: await write("unplaced", { title: "Merger" }) },
      broken: "text",
      shape: { collection: "notes", id: { exists: true } },
    };
    for (const [suffix, value] of Object.entries(forged)) {
      await payload.create({
        collection: PREFERENCES,
        data: {
          key: `admin-kit-recent-${suffix}`,
          user: { relationTo: "users", value: editor.id },
          value,
        } as never,
        user: editor,
      });
    }

    expect((await read(editor)).recents).toEqual([]);
  });

  it(`keeps the last ${RECENT_KEPT} documents, and reads them in as many queries as one`, async () => {
    const queries = async () => {
      const find = vi.spyOn(payload, "find");
      await read(editor);
      const count = find.mock.calls.length;
      find.mockRestore();
      return count;
    };

    await open(editor, "notes", await write("notes", { title: "Note 0" }));
    const forOne = await queries();
    for (let index = 1; index <= RECENT_KEPT; index += 1) {
      await open(editor, "notes", await write("notes", { title: `Note ${index}` }));
    }

    expect(await queries()).toBe(forOne);
    expect(await rowsOf(editor)).toHaveLength(RECENT_KEPT);
    const shown = titles(await read(editor));
    expect(shown).toHaveLength(RECENT_KEPT);
    expect(shown[0]).toBe(`Note ${RECENT_KEPT}`);
    expect(shown.at(-1)).toBe("Note 1");
  });
});

describe("two people", () => {
  it("keep separate pins and recents, and neither touches the other's rows", async () => {
    const note = await write("notes", { title: "Shared" });
    await pin(admin, "letters");
    await open(admin, "notes", note);
    const before = await rowsOf(admin);

    expect(await read(editor)).toMatchObject({
      pins: ["collection:notes", "collection:stories"],
      recents: [],
    });

    await unpin(editor, "letters");
    await unpin(editor, "notes");
    await open(editor, "notes", note);

    expect(await rowsOf(admin)).toEqual(before);
    expect((await read(admin)).pins).toEqual([
      "collection:notes",
      "collection:stories",
      "collection:letters",
    ]);
    expect(await rowsOf(editor)).toHaveLength(3);
  });
});

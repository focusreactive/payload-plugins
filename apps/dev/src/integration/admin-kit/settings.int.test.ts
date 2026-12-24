import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { metric, timeSeries } from "@focus-reactive/payload-plugin-admin-kit";
import {
  type CollectionConfig,
  createLocalReq,
  getAccessResults,
  type Payload,
  type PayloadRequest,
  type TypedUser,
} from "payload";
import { isValidElement } from "react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { SettingsAction } from "../../../../../packages/payload-plugin-admin-kit/dist/topbar/SettingsAction.js";
import { type AdminKitBoot, bootAdminKit, withBody } from "./boot";

// By path, not the rsc entry: both reach Payload's admin UI, whose CSS imports do not load in node.
vi.mock("@payloadcms/ui", () => ({}));
vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));
vi.mock("@payloadcms/ui/elements/RenderServerComponent", () => ({
  RenderServerComponent: () => null,
}));

const PATH = "/admin-kit/dashboard-settings";
const KEY = "dashboard-layout";

const collections: CollectionConfig[] = [
  { slug: "notes", fields: [{ name: "title", type: "text" }] },
  {
    slug: "secrets",
    access: { read: ({ req }) => (req.user as { role?: string } | null)?.role === "admin" },
    fields: [{ name: "title", type: "text" }],
  },
];

const dashboard = {
  widgets: {
    quotes: metric({ label: "Quotes", collection: "notes" }),
    pages: metric({ label: "Pages", collection: "notes" }),
    trend: timeSeries({ label: "Trend", collection: "notes", date: "createdAt" }),
    secret: metric({ label: "Secret", collection: "secrets" }),
    staff: metric({ label: "Staff", collection: "notes", roles: ["admin"] }),
  },
  layouts: {
    default: [
      { widget: "quotes", width: "small" as const },
      { widget: "pages", width: "medium" as const },
    ],
    admin: [
      { widget: "quotes", width: "small" as const },
      { widget: "pages", width: "medium" as const },
      { payloadWidget: "collections", width: "full" as const, data: { scope: "mine" } },
    ],
  },
};

type State = {
  widgets: { key: string; slug: string }[];
  layout: { id: string; width: string }[];
  roleDefaults: string[];
  newDefaults: string[];
  saved: boolean;
  recorded: string[];
};

let kit: AdminKitBoot;
let payload: Payload;
let editor: TypedUser;
let admin: TypedUser;
let itemsFromPreferences: (payload: Payload, user: TypedUser) => Promise<unknown>;

const endpoint = (method: "get" | "post") => {
  const found = payload.config.endpoints.find(
    (entry) => entry.path === PATH && entry.method === method
  );
  if (!found) {
    throw new Error(`the kit registered no ${method} ${PATH}`);
  }
  return found;
};

const call = async (req: PayloadRequest, method: "get" | "post") => {
  const response = await endpoint(method).handler(req);
  return { status: response.status, body: (await response.json()) as State & { error?: string } };
};

const get = async (user: TypedUser) => call(await kit.asUser(user), "get");

const post = async (user: TypedUser | null, text: string) =>
  call(withBody(user ? await kit.asUser(user) : await createLocalReq({}, payload), text), "post");

const send = (user: TypedUser, intent: unknown) => post(user, JSON.stringify(intent) ?? "");

const stored = async (user: TypedUser) => {
  const { docs } = await payload.find({
    collection: "payload-preferences",
    depth: 0,
    where: {
      and: [
        { key: { equals: KEY } },
        { "user.relationTo": { equals: "users" } },
        { "user.value": { equals: user.id } },
      ],
    },
  });
  return docs as unknown as { id: number; key: string; user: unknown; value: unknown }[];
};

const store = async (user: TypedUser, value: unknown) => {
  const [doc] = await stored(user);
  const data = { key: KEY, user: { relationTo: "users", value: user.id }, value } as never;
  await (doc
    ? payload.update({ collection: "payload-preferences", id: doc.id, data, user })
    : payload.create({ collection: "payload-preferences", data, user }));
};

const ids = (state: State) => state.layout.map((item) => item.id);

beforeAll(async () => {
  kit = await bootAdminKit({ collections, adminKit: { dashboard } });
  ({ payload } = kit);
  ({ editor, admin } = kit.users);

  const nextViews = fileURLToPath(import.meta.resolve("@payloadcms/next/views"));
  const loader = join(
    dirname(dirname(nextViews)),
    "views/Dashboard/Default/ModularDashboard/utils/getItemsFromPreferences.js"
  );
  ({ getItemsFromPreferences: itemsFromPreferences } = await import(pathToFileURL(loader).href));
});

afterAll(async () => {
  await kit?.teardown();
});

beforeEach(async () => {
  await payload.delete({
    collection: "payload-preferences",
    where: { key: { equals: KEY } },
  });
});

describe("GET dashboard settings", () => {
  it("asks for one stored layout, not every row", async () => {
    const find = vi.spyOn(payload, "find");
    await get(editor);
    const limits = find.mock.calls
      .filter(([args]) => args.collection === "payload-preferences")
      .map(([args]) => args.limit);
    find.mockRestore();
    expect(limits).toEqual([1]);
  });

  it("refuses a request without an admin user", async () => {
    const response = await endpoint("get").handler({ payload, user: null } as never);
    expect(response.status).toBe(401);
  });

  it("lists the widgets the viewer may see and the role default when nothing is saved", async () => {
    const { status, body } = await get(editor);

    expect(status).toBe(200);
    expect(body.widgets.map((widget) => widget.key)).toEqual(["quotes", "pages", "trend"]);
    expect(body).toMatchObject({
      layout: [
        { id: "admin-kit-quotes-0", width: "small" },
        { id: "admin-kit-pages-1", width: "medium" },
      ],
      roleDefaults: ["quotes", "pages"],
      newDefaults: [],
      saved: false,
      recorded: [],
    });
    expect((await get(admin)).body.widgets.map((widget) => widget.key)).toEqual([
      "quotes",
      "pages",
      "trend",
      "secret",
      "staff",
      "collections",
    ]);
  });

  it("returns the saved layout and the role defaults that are new to it", async () => {
    await store(editor, {
      layouts: [{ id: "admin-kit-trend-5", width: "large" }],
      adminKit: { defaults: ["quotes"] },
    });

    expect((await get(editor)).body).toMatchObject({
      layout: [{ id: "admin-kit-trend-5", width: "large" }],
      saved: true,
      recorded: ["quotes"],
      newDefaults: ["pages"],
    });
  });

  it("reads a malformed stored layout without failing", async () => {
    await store(editor, {
      layouts: [null, "x", { width: "small" }, { id: "admin-kit-trend-5", width: "large" }],
      adminKit: { defaults: {} },
    });
    const { status, body } = await get(editor);

    expect(status).toBe(200);
    expect(body).toMatchObject({
      layout: [{ id: "admin-kit-trend-5", width: "large" }],
      saved: true,
      recorded: [],
      newDefaults: ["quotes", "pages"],
    });

    await store(editor, "not a layout");
    expect((await get(editor)).body).toMatchObject({ saved: false, layout: expect.any(Array) });
  });

  it("treats a reset layout as the role default", async () => {
    await store(editor, { layouts: null, adminKit: { defaults: ["quotes"] } });
    const { body } = await get(editor);

    expect(body).toMatchObject({ saved: false, newDefaults: [] });
    expect(ids(body)).toEqual(["admin-kit-quotes-0", "admin-kit-pages-1"]);
  });
});

describe("POST dashboard settings", () => {
  it("hides a widget, writes the format Payload's dashboard reads, and answers the new state", async () => {
    const { status, body } = await send(editor, { intent: "hide", widget: "quotes" });

    expect(status).toBe(200);
    expect(body).toMatchObject({ saved: true, recorded: ["quotes", "pages"], newDefaults: [] });
    expect(ids(body)).toEqual(["admin-kit-pages-1"]);

    const [doc] = await stored(editor);
    expect(doc).toMatchObject({
      key: KEY,
      user: { relationTo: "users" },
      value: {
        layouts: [
          { id: "admin-kit-pages-1", width: "medium", minWidth: "x-small", maxWidth: "full" },
        ],
        adminKit: { defaults: ["quotes", "pages"] },
      },
    });
    expect(await itemsFromPreferences(payload, editor)).toEqual([
      { id: "admin-kit-pages-1", width: "medium", minWidth: "x-small", maxWidth: "full" },
    ]);
  });

  it("shows a role default at its role position with a fresh string id", async () => {
    await send(editor, { intent: "hide", widget: "quotes" });
    const { body } = await send(editor, { intent: "show", widget: "quotes" });

    expect(ids(body)).toEqual([
      expect.stringMatching(/^admin-kit-quotes-\d+$/u),
      "admin-kit-pages-1",
    ]);
    expect(body.layout[0]).toMatchObject({ width: "small" });
  });

  it("gives a Payload widget back the data its role layout has", async () => {
    const [workflows] = (await get(admin)).body.layout.slice(-1);
    expect(workflows).toMatchObject({ id: "collections-2", data: { scope: "mine" } });

    await send(admin, { intent: "hide", widget: "collections" });
    const { body } = await send(admin, { intent: "show", widget: "collections" });
    expect(body.layout.at(-1)).toEqual({
      ...workflows,
      id: expect.stringMatching(/^collections-/u),
    });
    expect(await itemsFromPreferences(payload, admin)).toEqual(body.layout);
  });

  it("appends a widget outside the role default", async () => {
    const { body } = await send(editor, { intent: "show", widget: "trend" });

    expect(ids(body)).toEqual([
      "admin-kit-quotes-0",
      "admin-kit-pages-1",
      expect.stringMatching(/^admin-kit-trend-\d+$/u),
    ]);
    expect(body.recorded).toEqual(["quotes", "pages", "trend"]);
  });

  it("resets to the role default and records the role defaults as seen", async () => {
    await send(editor, { intent: "hide", widget: "quotes" });
    const { status, body } = await send(editor, { intent: "reset" });

    expect(status).toBe(200);
    expect(body).toMatchObject({ saved: false, newDefaults: [] });
    expect(ids(body)).toEqual(["admin-kit-quotes-0", "admin-kit-pages-1"]);
    expect((await stored(editor))[0]?.value).toEqual({
      layouts: null,
      adminKit: { defaults: ["quotes", "pages"] },
    });
    expect(await itemsFromPreferences(payload, editor)).toBeNull();
  });

  it("keeps a new role default new until the viewer toggles it", async () => {
    await store(editor, {
      layouts: [{ id: "admin-kit-quotes-3", width: "small" }],
      adminKit: { defaults: ["quotes"] },
    });

    const shown = await send(editor, { intent: "show", widget: "trend" });
    expect(shown.body.newDefaults).toEqual(["pages"]);
    expect(shown.body.recorded).toEqual(["quotes", "trend"]);

    const seen = await send(editor, { intent: "show", widget: "pages" });
    expect(seen.body.newDefaults).toEqual([]);
    expect(ids(seen.body)).toEqual([
      "admin-kit-quotes-3",
      expect.stringMatching(/^admin-kit-pages-\d+$/u),
      expect.stringMatching(/^admin-kit-trend-\d+$/u),
    ]);
  });

  it("repairs a malformed stored layout on the next write", async () => {
    await store(editor, {
      layouts: [null, "x", { width: "small" }, { id: "admin-kit-trend-5", width: "large" }],
      adminKit: { defaults: "nope" },
    });
    await send(editor, { intent: "show", widget: "pages" });

    const value = (await stored(editor))[0]?.value as { layouts: { id: unknown }[] };
    expect(value.layouts.map((item) => item.id)).toEqual([
      expect.stringMatching(/^admin-kit-pages-\d+$/u),
      "admin-kit-trend-5",
    ]);
  });

  it("lands two intents sent one after the other", async () => {
    await send(editor, { intent: "hide", widget: "quotes" });
    await send(editor, { intent: "show", widget: "trend" });

    expect((await get(editor)).body.layout.map((item) => item.id)).toEqual([
      "admin-kit-pages-1",
      expect.stringMatching(/^admin-kit-trend-\d+$/u),
    ]);
    expect(await stored(editor)).toHaveLength(1);
  });

  it("settles two overlapping first writes on one row", async () => {
    const find = payload.find.bind(payload);
    let empty = 0;
    const gate: { release?: () => void } = {};
    const bothEmpty = new Promise<void>((resolve) => {
      gate.release = resolve;
    });
    const spy = vi.spyOn(payload, "find").mockImplementation((async (
      args: Parameters<Payload["find"]>[0]
    ) => {
      const result = await find(args);
      const writeLookup =
        args.collection === "payload-preferences" && args.overrideAccess === false;
      if (writeLookup && result.docs.length === 0 && empty < 2) {
        empty += 1;
        if (empty === 2) {
          gate.release?.();
        }
        await bothEmpty;
      }
      return result;
    }) as never);
    try {
      const answers = await Promise.all([
        send(editor, { intent: "hide", widget: "quotes" }),
        send(editor, { intent: "hide", widget: "pages" }),
      ]);
      expect(empty).toBe(2);
      expect(answers.map(({ status }) => status)).toEqual([200, 200]);
    } finally {
      spy.mockRestore();
    }

    const rows = await stored(editor);
    expect(rows).toHaveLength(1);
    const layout = (rows[0]?.value as { layouts?: { id: string }[] } | undefined)?.layouts ?? [];
    expect([["admin-kit-pages-1"], ["admin-kit-quotes-0"]]).toContainEqual(
      layout.map((item) => item.id)
    );
    expect(ids((await get(editor)).body)).toEqual(layout.map((item) => item.id));
    expect(
      ((await itemsFromPreferences(payload, editor)) as { id: string }[]).map((item) => item.id)
    ).toEqual(layout.map((item) => item.id));
  });

  describe("with duplicate rows already stored", () => {
    const duplicate = (layouts: { id: string; width: string }[], createdAt: string) =>
      payload.create({
        collection: "payload-preferences",
        data: {
          key: KEY,
          user: { relationTo: "users", value: editor.id },
          value: { layouts },
          createdAt,
        } as never,
        user: editor,
      });
    const dashboardIds = async () =>
      ((await itemsFromPreferences(payload, editor)) as { id: string }[]).map((item) => item.id);

    // The newest row is neither the lowest nor the highest id, so only Payload's order finds it.
    let shown: { id: number | string };
    beforeEach(async () => {
      await duplicate([{ id: "admin-kit-quotes-0", width: "small" }], "2026-12-01T10:00:00.000Z");
      shown = await duplicate(
        [{ id: "admin-kit-pages-1", width: "medium" }],
        "2026-12-03T10:00:00.000Z"
      );
      await duplicate([{ id: "admin-kit-staff-2", width: "small" }], "2026-12-02T10:00:00.000Z");
    });

    it("shows the row Payload's dashboard shows", async () => {
      expect(await stored(editor)).toHaveLength(3);
      expect(await dashboardIds()).toEqual(["admin-kit-pages-1"]);
      expect(ids((await get(editor)).body)).toEqual(await dashboardIds());
    });

    it("repairs them on the next write, keeping the row the dashboard shows", async () => {
      await send(editor, { intent: "show", widget: "trend" });

      expect((await stored(editor)).map((row) => row.id)).toEqual([shown.id]);
      const after = ["admin-kit-pages-1", expect.stringMatching(/^admin-kit-trend-\d+$/u)];
      expect(await dashboardIds()).toEqual(after);
      expect(ids((await get(editor)).body)).toEqual(after);
    });
  });

  it("writes only the caller's own preference", async () => {
    await send(admin, { intent: "show", widget: "secret" });
    await send(editor, { intent: "hide", widget: "pages" });

    expect(ids((await get(admin)).body)).toEqual([
      "admin-kit-quotes-0",
      "admin-kit-pages-1",
      "collections-2",
      expect.stringMatching(/^admin-kit-secret-\d+$/u),
    ]);
    expect(ids((await get(editor)).body)).toEqual(["admin-kit-quotes-0"]);
  });

  it("refuses a widget outside the viewer's catalog", async () => {
    for (const widget of ["missing", "secret", "staff"]) {
      const { status, body } = await send(editor, { intent: "show", widget });
      expect(status).toBe(400);
      expect(body.error).toEqual(expect.any(String));
    }
    expect(await stored(editor)).toHaveLength(0);
  });

  it("refuses a malformed body", async () => {
    const bodies: unknown[] = [
      undefined,
      null,
      [],
      "show",
      {},
      { intent: "flip", widget: "quotes" },
      { intent: "show" },
      { intent: "hide", widget: 3 },
    ];
    for (const body of bodies) {
      expect((await send(editor, body)).status).toBe(400);
    }
    const unparsable = await post(editor, "{ intent:");
    expect(unparsable.status).toBe(400);
    expect(await stored(editor)).toHaveLength(0);
  });

  it("refuses a request without an admin user", async () => {
    expect((await post(null, '{ "intent": "reset" }')).status).toBe(401);
    const customer = { ...editor, collection: "customers" } as TypedUser;
    expect((await send(customer, { intent: "reset" })).status).toBe(403);
  });
});

describe("SettingsAction", () => {
  const launcherProps = async (viewType: string) => {
    const req = await kit.asUser(editor);
    const element = await SettingsAction({
      i18n: req.i18n,
      payload,
      permissions: await getAccessResults({ req }),
      req,
      user: editor,
      visibleEntities: { collections: ["notes"], globals: [] },
      viewType,
    });
    return isValidElement(element) ? (element.props as Record<string, unknown>) : null;
  };

  it("reads the saved layout only on the dashboard, and marks new role defaults there", async () => {
    await store(editor, {
      layouts: [{ id: "admin-kit-quotes-1", width: "small" }],
      adminKit: { defaults: ["quotes"] },
    });
    const find = vi.spyOn(payload, "find");
    const preferenceReads = () =>
      find.mock.calls.filter(([args]) => args.collection === "payload-preferences").length;

    expect(await launcherProps("list")).toEqual({
      dashboard: true,
      endpoint: "/api/admin-kit/dashboard-settings",
      entries: [],
      hasNew: false,
    });
    expect(preferenceReads()).toBe(0);

    expect(await launcherProps("dashboard")).toMatchObject({ hasNew: true });
    expect(preferenceReads()).toBe(1);
    find.mockRestore();
  });
});

import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import {
  custom,
  heatmap,
  metric,
  metrics,
  photoCard,
  timeSeries,
} from "@focus-reactive/payload-plugin-admin-kit";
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
import { shownSpans } from "../../../../../packages/payload-plugin-admin-kit/dist/settings/personal-layout.js";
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

const REPEATING = "repeating";
const REPEATING_EMAIL = "repeating@kit.test";
const forRepeating = { roles: [REPEATING] };

const dashboard = {
  widgets: {
    quotes: metric({ label: "Quotes", collection: "notes" }),
    pages: metric({ label: "Pages", collection: "notes" }),
    trend: timeSeries({ label: "Trend", collection: "notes", date: "createdAt" }),
    secret: metric({ label: "Secret", collection: "secrets" }),
    staff: metric({ label: "Staff", collection: "notes", roles: ["admin"] }),
    band: metrics({ label: "Band", items: ["quotes"], ...forRepeating }),
    heat: heatmap({ label: "Heat", collection: "notes", date: "createdAt", ...forRepeating }),
    photo: photoCard({ label: "Photo", collection: "notes", image: "title", ...forRepeating }),
    raised: metric({
      label: "Raised",
      collection: "notes",
      span: 3,
      ...forRepeating,
    }),
    plain: custom({ label: "Plain", Component: "./Plain#Plain", ...forRepeating }),
  },
  layouts: {
    default: [{ widget: "quotes" }, { widget: "pages" }],
    admin: [
      { widget: "quotes" },
      { widget: "pages" },
      { payloadWidget: "collections", data: { scope: "mine" } },
    ],
    [REPEATING]: [
      { widget: "quotes" },
      { payloadWidget: "collections", span: 1, data: { scope: "mine" } },
      { widget: "quotes", span: 3 },
      { payloadWidget: "collections", span: 2, data: { scope: "team" } },
    ],
  },
};

type State = {
  widgets: { key: string; on: boolean; isNew: boolean }[];
  customized: boolean;
};

type StoredValue = {
  layouts: { id: string; width: string; data?: unknown }[] | null;
  adminKit?: { defaults: string[] };
};

let kit: AdminKitBoot;
let payload: Payload;
let editor: TypedUser;
let admin: TypedUser;
let repeating: TypedUser;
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

const storedValue = async (user: TypedUser) => (await stored(user))[0]?.value as StoredValue;

const layoutOf = async (user: TypedUser) => (await storedValue(user)).layouts ?? [];

const idsOf = async (user: TypedUser) => (await layoutOf(user)).map(({ id }) => id);

const slugOf = ({ id }: { id: string }) => id.replace(/-\d+$/u, "");

const spansFor = async (user: TypedUser) => {
  const req = await kit.asUser(user);
  return shownSpans({
    req,
    user,
    permissions: await getAccessResults({ req }),
    options: payload.config.custom.adminKit,
  });
};

const shownIn = ({ widgets }: State) => widgets.filter(({ on }) => on).map(({ key }) => key);

const newIn = ({ widgets }: State) => widgets.filter(({ isNew }) => isNew).map(({ key }) => key);

beforeAll(async () => {
  kit = await bootAdminKit({
    collections,
    adminKit: {
      dashboard,
      roles: (user) => {
        const { email, role } = user as unknown as { email: string; role: string };
        return [email === REPEATING_EMAIL ? REPEATING : role];
      },
    },
  });
  ({ payload } = kit);
  ({ editor, admin } = kit.users);
  repeating = {
    ...(await payload.create({
      collection: "users",
      data: { email: REPEATING_EMAIL, role: "editor", password: "password123" } as never,
    })),
    collection: "users",
  } as TypedUser;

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
    expect(body).toEqual({
      widgets: [
        { key: "quotes", label: "Quotes", on: true, isNew: false },
        { key: "pages", label: "Pages", on: true, isNew: false },
        { key: "trend", label: "Trend", on: false, isNew: false },
      ],
      customized: false,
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

  it("tells what the saved layout shows and which role defaults are new to it", async () => {
    await store(editor, {
      layouts: [{ id: "admin-kit-trend-5", width: "large" }],
      adminKit: { defaults: ["quotes"] },
    });

    const { body } = await get(editor);
    expect(body.customized).toBe(true);
    expect(shownIn(body)).toEqual(["trend"]);
    expect(newIn(body)).toEqual(["pages"]);
  });

  it("reads a malformed stored layout without failing", async () => {
    await store(editor, {
      layouts: [null, "x", { width: "small" }, { id: "admin-kit-trend-5", width: "large" }],
      adminKit: { defaults: {} },
    });
    const { status, body } = await get(editor);

    expect(status).toBe(200);
    expect(body.customized).toBe(true);
    expect(shownIn(body)).toEqual(["trend"]);
    expect(newIn(body)).toEqual(["quotes", "pages"]);

    await store(editor, "not a layout");
    const unreadable = (await get(editor)).body;
    expect(unreadable.customized).toBe(false);
    expect(shownIn(unreadable)).toEqual(["quotes", "pages"]);
  });

  it("treats a reset layout as the role default", async () => {
    await store(editor, { layouts: null, adminKit: { defaults: ["quotes"] } });
    const { body } = await get(editor);

    expect(body.customized).toBe(false);
    expect(shownIn(body)).toEqual(["quotes", "pages"]);
    expect(newIn(body)).toEqual([]);
  });
});

describe("POST dashboard settings", () => {
  it("hides a widget, writes the format Payload's dashboard reads, and answers the new state", async () => {
    const { status, body } = await send(editor, { intent: "hide", widget: "quotes" });

    expect(status).toBe(200);
    expect(body.customized).toBe(true);
    expect(shownIn(body)).toEqual(["pages"]);
    expect(newIn(body)).toEqual([]);

    const [doc] = await stored(editor);
    expect(doc).toMatchObject({
      key: KEY,
      user: { relationTo: "users" },
      value: {
        layouts: [{ id: "admin-kit-pages-1", width: "full" }],
        adminKit: { defaults: ["quotes", "pages"] },
      },
    });
    expect(await itemsFromPreferences(payload, editor)).toEqual([
      { id: "admin-kit-pages-1", width: "full" },
    ]);
  });

  it("shows a role default at its role position with a fresh string id", async () => {
    await send(editor, { intent: "hide", widget: "quotes" });
    const { body } = await send(editor, { intent: "show", widget: "quotes" });

    expect(shownIn(body)).toEqual(["quotes", "pages"]);
    expect(await layoutOf(editor)).toEqual([
      expect.objectContaining({
        id: expect.stringMatching(/^admin-kit-quotes-\d+$/u),
        width: "full",
      }),
      expect.objectContaining({ id: "admin-kit-pages-1" }),
    ]);
  });

  it("gives a Payload widget back the data its role layout has", async () => {
    await send(admin, { intent: "hide", widget: "collections" });
    await send(admin, { intent: "show", widget: "collections" });

    const layout = await layoutOf(admin);
    expect(layout.at(-1)).toMatchObject({
      id: expect.stringMatching(/^collections-\d+$/u),
      width: "full",
      data: { scope: "mine" },
    });
    expect(await itemsFromPreferences(payload, admin)).toEqual(layout);
  });

  it.each(["quotes", "collections"])(
    "hides every place of %s, and shows it in all of them again, each with its own span and data",
    async (widget) => {
      const slug = widget === "quotes" ? "admin-kit-quotes" : widget;
      const hidden = await send(repeating, { intent: "hide", widget });
      expect(shownIn(hidden.body)).not.toContain(widget);
      expect((await layoutOf(repeating)).map(slugOf)).not.toContain(slug);

      await send(repeating, { intent: "show", widget });
      const layout = await layoutOf(repeating);
      expect(layout.map((item) => [slugOf(item), item.data])).toEqual([
        ["admin-kit-quotes", undefined],
        ["collections", { scope: "mine" }],
        ["admin-kit-quotes", undefined],
        ["collections", { scope: "team" }],
      ]);
      expect(await spansFor(repeating)).toEqual([1, 1, 3, 2]);
      expect(new Set(layout.map(({ id }) => id)).size).toBe(4);
    }
  );

  it("changes nothing on the dashboard when the widget is already shown", async () => {
    await send(editor, { intent: "show", widget: "trend" });
    const before = await layoutOf(editor);
    await send(editor, { intent: "show", widget: "trend" });

    expect(await layoutOf(editor)).toEqual(before);
  });

  it("puts a role default first when none of the defaults before it are left", async () => {
    await store(editor, { layouts: [{ id: "admin-kit-trend-5", width: "large" }] });
    await send(editor, { intent: "show", widget: "pages" });

    expect((await layoutOf(editor)).map(slugOf)).toEqual(["admin-kit-pages", "admin-kit-trend"]);
  });

  it("gives a widget outside the role default its own span, else the span of its kind", async () => {
    const spans = { band: 4, trend: 2, heat: 2, photo: 2, pages: 1, raised: 3, plain: 1 };
    for (const widget of Object.keys(spans)) {
      await send(repeating, { intent: "show", widget });
    }

    expect(await spansFor(repeating)).toEqual([1, 1, 3, 2, ...Object.values(spans)]);
  });

  it("takes the spans of a layout saved with Payload's own widths from the config", async () => {
    await store(repeating, {
      layouts: [
        { id: "admin-kit-raised-5", width: "small" },
        { id: "collections-6", width: "x-large" },
      ],
    });

    expect(await spansFor(repeating)).toEqual([3, 1]);
  });

  it("appends a widget outside the role default", async () => {
    const { body } = await send(editor, { intent: "show", widget: "trend" });

    expect(shownIn(body)).toEqual(["quotes", "pages", "trend"]);
    expect(await idsOf(editor)).toEqual([
      "admin-kit-quotes-0",
      "admin-kit-pages-1",
      expect.stringMatching(/^admin-kit-trend-\d+$/u),
    ]);
    expect((await storedValue(editor)).adminKit?.defaults).toEqual(["quotes", "pages", "trend"]);
  });

  it("resets to the role default and records the role defaults as seen", async () => {
    await send(editor, { intent: "hide", widget: "quotes" });
    const { status, body } = await send(editor, { intent: "reset" });

    expect(status).toBe(200);
    expect(body.customized).toBe(false);
    expect(shownIn(body)).toEqual(["quotes", "pages"]);
    expect(newIn(body)).toEqual([]);
    expect(await storedValue(editor)).toEqual({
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
    expect(newIn(shown.body)).toEqual(["pages"]);
    expect((await storedValue(editor)).adminKit?.defaults).toEqual(["quotes", "trend"]);

    const seen = await send(editor, { intent: "show", widget: "pages" });
    expect(newIn(seen.body)).toEqual([]);
    expect(await idsOf(editor)).toEqual([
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

    expect(await idsOf(editor)).toEqual([
      expect.stringMatching(/^admin-kit-pages-\d+$/u),
      "admin-kit-trend-5",
    ]);
  });

  it("lands two intents sent one after the other", async () => {
    await send(editor, { intent: "hide", widget: "quotes" });
    await send(editor, { intent: "show", widget: "trend" });

    expect(await idsOf(editor)).toEqual([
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
    const [left] = await idsOf(editor);
    expect(["admin-kit-pages-1", "admin-kit-quotes-0"]).toContain(left);
    expect(shownIn((await get(editor)).body)).toEqual([
      left === "admin-kit-pages-1" ? "pages" : "quotes",
    ]);
    expect(await itemsFromPreferences(payload, editor)).toEqual(await layoutOf(editor));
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
      expect(shownIn((await get(editor)).body)).toEqual(["pages"]);
    });

    it("repairs them on the next write, keeping the row the dashboard shows", async () => {
      await send(editor, { intent: "show", widget: "trend" });

      expect((await stored(editor)).map((row) => row.id)).toEqual([shown.id]);
      expect(await dashboardIds()).toEqual([
        "admin-kit-pages-1",
        expect.stringMatching(/^admin-kit-trend-\d+$/u),
      ]);
      expect(shownIn((await get(editor)).body)).toEqual(["pages", "trend"]);
    });
  });

  it("writes only the caller's own preference", async () => {
    await send(admin, { intent: "show", widget: "secret" });
    await send(editor, { intent: "hide", widget: "pages" });

    expect(await idsOf(admin)).toEqual([
      "admin-kit-quotes-0",
      "admin-kit-pages-1",
      "collections-2",
      expect.stringMatching(/^admin-kit-secret-\d+$/u),
    ]);
    expect(await idsOf(editor)).toEqual(["admin-kit-quotes-0"]);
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

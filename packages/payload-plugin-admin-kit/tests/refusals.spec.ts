import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  defineAccessPolicy,
  gate,
  nobody,
  withAccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import {
  buildConfig,
  createLocalReq,
  getAccessResults,
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
  type WidgetServerProps,
} from "payload";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { adminKitPlugin, custom, metric, metrics } from "../src/index";

vi.mock("@payloadcms/ui", () => ({ Link: () => null }));

const { KitWidget } = await import("../src/dashboard/KitWidget");

const PASSWORD = "refusals-password-1";
const SEARCH = "/admin-kit/search?q=meridian";
const SETTINGS = "/admin-kit/dashboard-settings";
const SIDEBAR = "/admin-kit/sidebar";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];
const isAdmin = gate(({ req }) => rolesOf(req).includes("admin"));
const isEditor = gate(({ req }) =>
  rolesOf(req).some((role) => role === "admin" || role === "editor")
);
const isUser = gate(({ req }) => req.user?.collection === "users");
const isPanelUser = gate(
  ({ req }) => req.user?.collection === "users" && !(req.user as { suspended?: boolean }).suspended
);

const access = {
  search: isEditor,
  customizeDashboard: isEditor,
  personalizeSidebar: isEditor,
  "openView:drafts": isEditor,
  "openView:margins": isAdmin,
};

const policy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: isUser,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: isPanelUser,
    },
    customers: { create: nobody, read: nobody, update: nobody, delete: nobody, admin: nobody },
    notes: { create: isAdmin, read: isEditor, update: isAdmin, delete: isAdmin },
    margins: { create: isAdmin, read: isAdmin, update: isAdmin, delete: isAdmin },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: nobody, update: nobody, delete: nobody },
  },
  globals: {},
  jobs: { run: nobody, queue: nobody, cancel: nobody },
  plugins: {
    "admin-kit": access,
  },
} as Parameters<typeof defineAccessPolicy>[0]);

const dir = mkdtempSync(join(tmpdir(), "admin-kit-refusals-"));
const headers: Record<string, Record<string, string>> = { anonymous: {} };

const loadTotal = vi.fn(async () => ({ value: 41 }));

let payload: Payload;

const send = async (path: string, init: RequestInit = {}) => {
  const response = await handleEndpoints({
    config: payload.config,
    request: new Request(`http://localhost/api${path}`, init),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

const read = (who: string, path: string) => send(path, { headers: headers[who] });

const write = (
  who: string,
  body: string,
  { path = SETTINGS, contentType = "application/json" } = {}
) =>
  send(path, {
    method: "POST",
    headers: { ...headers[who], "content-type": contentType },
    body,
  });

const widget = async (who: string, key: string) => {
  const { user } = await payload.auth({ headers: new Headers(headers[who]) });
  const req = await createLocalReq({ user: user ?? undefined }, payload);
  const element = (await KitWidget({
    req,
    permissions: await getAccessResults({ req }),
    widgetSlug: `admin-kit-${key}`,
    widgetData: {},
  } as unknown as WidgetServerProps)) as { props: Record<string, unknown> };
  return element.props;
};

const storedPreferences = async () =>
  (await payload.count({ collection: "payload-preferences" as never })).totalDocs;

const signIn = async (name: string, collection: string, data: Record<string, unknown> = {}) => {
  const email = `${name}@refusals.test`;
  await payload.create({
    collection: collection as never,
    data: { email, password: PASSWORD, ...data } as never,
  });
  const { token } = await payload.login({
    collection: collection as never,
    data: { email, password: PASSWORD } as never,
  });
  headers[name] = { authorization: `JWT ${token}` };
};

beforeAll(async () => {
  payload = await getPayload({
    key: "admin-kit-refusals",
    config: withAccessPolicy(
      policy,
      buildConfig({
        secret: "admin-kit-refusals-secret",
        telemetry: false,
        typescript: { autoGenerate: false },
        db: sqliteAdapter({ client: { url: `file:${join(dir, "test.db")}` } }),
        admin: { user: "users" },
        collections: [
          {
            slug: "users",
            auth: { useAPIKey: true },
            fields: [
              { name: "roles", type: "select", hasMany: true, options: ["admin", "editor"] },
              { name: "suspended", type: "checkbox" },
            ],
          },
          { slug: "customers", auth: true, fields: [] },
          {
            slug: "notes",
            admin: { useAsTitle: "title" },
            fields: [{ name: "title", type: "text" }],
          },
          { slug: "margins", fields: [{ name: "title", type: "text" }] },
        ],
        plugins: [
          adminKitPlugin({
            access,
            views: {
              drafts: { path: "/drafts", Component: "./Drafts#Drafts", label: "Drafts" },
              margins: { path: "/margins", Component: "./Margins#Margins", label: "Margins" },
            },
            sidebar: {
              sections: [
                {
                  groups: [
                    {
                      label: "Content",
                      entries: [{ collection: "notes" }, { collection: "margins" }],
                    },
                  ],
                },
              ],
            },
            search: {
              sources: [
                { collection: "notes", fields: ["title"], title: "title" },
                { collection: "margins", fields: ["title"], title: "title" },
              ],
            },
            dashboard: {
              widgets: {
                notes: metric({ label: "Notes", collection: "notes" }),
                margins: metric({ label: "Margins", collection: "margins" }),
                band: metrics({ label: "At a glance", items: ["notes", "margins"] }),
                total: metric({ label: "Total", load: loadTotal }),
                chart: custom({ label: "Chart", Component: "./Chart#Chart" }),
              },
              layouts: { default: [{ widget: "notes" }] },
            },
          }),
        ],
      })
    ),
  });
  await signIn("customer", "customers");
  await signIn("noRole", "users");
  await signIn("suspended", "users", { roles: ["admin"], suspended: true });
  await signIn("editor", "users", { roles: ["editor"] });
  await signIn("admin", "users", { roles: ["admin"] });

  const apiKey = "admin-kit-refusals-api-key";
  await payload.create({
    collection: "users" as never,
    data: {
      email: "machine@refusals.test",
      password: PASSWORD,
      roles: ["admin"],
      enableAPIKey: true,
      apiKey,
    } as never,
  });
  headers.apiKey = { authorization: `users API-Key ${apiKey}` };

  for (const collection of ["notes", "margins"]) {
    await payload.create({
      collection: collection as never,
      data: { title: `Meridian ${collection}` } as never,
    });
  }
}, 120_000);

afterAll(async () => {
  await payload?.destroy();
  rmSync(dir, { recursive: true, force: true });
});

const REFUSED = [
  ["an anonymous visitor", "anonymous", 401],
  ["a user of another collection", "customer", 403],
  ["a panel user with no role", "noRole", 403],
  ["an admin whom access.admin refuses", "suspended", 403],
  ["an admin's API key", "apiKey", 403],
] as const;

describe.each(REFUSED)("%s", (_label, who, status) => {
  it.each([SEARCH, SETTINGS])(`gets ${status} from GET %s`, async (path) => {
    const answer = await read(who, path);

    expect(answer.status).toBe(status);
    expect(JSON.stringify(answer.body)).not.toMatch(/meridian|widgets/iu);
  });

  it.each([
    ["layout", SETTINGS, '{ "intent": "reset" }'],
    ["pin", SIDEBAR, '{ "intent": "pin", "pin": "collection:notes" }'],
    ["recent document", SIDEBAR, '{ "intent": "opened", "collection": "notes", "id": "1" }'],
  ])(`gets ${status} from a %s write, and nothing is stored`, async (_kind, path, body) => {
    const before = await storedPreferences();

    expect((await write(who, body, { path })).status).toBe(status);
    expect(await storedPreferences()).toBe(before);
  });
});

describe.each([
  ["an anonymous visitor", "anonymous"],
  ["a user of another collection", "customer"],
  ["an admin whom access.admin refuses", "suspended"],
])("%s", (_label, who) => {
  it.each(["notes", "total", "chart", "gone"])(
    "is refused the widget %s before anything of it runs",
    async (key) => {
      loadTotal.mockClear();

      expect(await widget(who, key)).toEqual({ state: "no-access", noAccess: key, title: key });
      expect(loadTotal).not.toHaveBeenCalled();
    }
  );
});

describe("a panel user with no role", () => {
  it("gets a widget that names no roles", async () => {
    const { data } = await widget("noRole", "total");

    await expect(data).resolves.toMatchObject({ state: "ready" });
  });
});

describe("an editor who holds the capabilities", () => {
  it("finds only documents of the collections the policy lets them read", async () => {
    const editor = await read("editor", SEARCH);
    const admin = await read("admin", SEARCH);

    expect(editor.status).toBe(200);
    expect(JSON.stringify(editor.body)).toContain("Meridian notes");
    expect(JSON.stringify(editor.body)).not.toContain("Meridian margins");
    expect(JSON.stringify(admin.body)).toContain("Meridian margins");
  });

  it("is told of no widget, and may show none, that reads a refused collection", async () => {
    const { body } = await read("editor", SETTINGS);

    expect((body.widgets as { key: string }[]).map(({ key }) => key)).toEqual([
      "notes",
      "band",
      "total",
      "chart",
    ]);
    expect((await write("editor", '{ "intent": "show", "widget": "margins" }')).status).toBe(400);
  });

  it("is told of no band member that reads a refused collection", async () => {
    const [editor, admin] = await Promise.all(
      ["editor", "admin"].map(async (who) => {
        const { widgets } = (await read(who, SETTINGS)).body as {
          widgets: { key: string; items?: string[] }[];
        };
        const { data, tiles } = await widget(who, "band");
        return {
          settings: widgets.find(({ key }) => key === "band")?.items,
          tiles: (tiles as { key: string }[]).map(({ key }) => key),
          loaded: ((await data) as { model: { items: { key: string }[] } }).model.items.map(
            ({ key }) => key
          ),
        };
      })
    );

    const both = ["notes", "margins"];
    expect(admin).toEqual({ settings: both, tiles: both, loaded: both });
    expect(editor).toEqual({ settings: ["notes"], tiles: ["notes"], loaded: ["notes"] });
  });

  it.each([
    ["layout", SETTINGS],
    ["sidebar", SIDEBAR],
  ])("is refused a %s write that is not JSON, too large or not an intent", async (_kind, path) => {
    const before = await storedPreferences();
    const status = async (body: string, contentType?: string) =>
      (await write("editor", body, { path, contentType })).status;

    expect(await status("intent=reset", "text/plain")).toBe(415);
    expect(await status("{ intent:")).toBe(400);
    expect(await status('{ "intent": "flip" }')).toBe(400);
    expect(await status(JSON.stringify({ padding: "x".repeat(5_000_000) }))).toBe(413);
    expect(await storedPreferences()).toBe(before);
  });

  it("may pin and record only what the policy lets them read", async () => {
    const before = await storedPreferences();
    const change = async (intent: object) =>
      write("editor", JSON.stringify(intent), { path: SIDEBAR });

    expect((await change({ intent: "pin", pin: "collection:margins" })).status).toBe(400);
    expect((await change({ intent: "opened", collection: "margins", id: "1" })).status).toBe(404);
    expect((await change({ intent: "opened", collection: "users", id: "1" })).status).toBe(404);
    expect(await storedPreferences()).toBe(before);

    expect((await change({ intent: "opened", collection: "notes", id: "1" })).body).toMatchObject({
      pins: ["collection:notes"],
      recents: [{ collection: "notes", id: "1", title: "Meridian notes" }],
    });
  });

  it("is told which capabilities they hold", async () => {
    expect((await read("editor", "/admin-kit/capabilities")).body).toEqual({
      search: true,
      customizeDashboard: true,
      personalizeSidebar: true,
      "openView:drafts": true,
      "openView:margins": false,
    });
    expect((await read("noRole", "/admin-kit/capabilities")).body).toEqual({
      search: false,
      customizeDashboard: false,
      personalizeSidebar: false,
      "openView:drafts": false,
      "openView:margins": false,
    });
  });
});

describe("a custom view with no gate in the policy", () => {
  it("stops the boot", async () => {
    const plugin = adminKitPlugin({
      access: {
        search: isEditor,
        customizeDashboard: isEditor,
        personalizeSidebar: isEditor,
      },
      views: { drafts: { path: "/drafts", Component: "./Drafts#Drafts", label: "Drafts" } },
    });

    await expect(async () => plugin({ collections: [] } as never)).rejects.toThrow(
      /openView:drafts/u
    );
  });
});

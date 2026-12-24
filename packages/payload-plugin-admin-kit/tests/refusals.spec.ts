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
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
} from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { adminKitPlugin, metric } from "../src/index";

const PASSWORD = "refusals-password-1";
const SEARCH = "/admin-kit/search?q=meridian";
const SETTINGS = "/admin-kit/dashboard-settings";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];
const isAdmin = gate(({ req }) => rolesOf(req).includes("admin"));
const isEditor = gate(({ req }) =>
  rolesOf(req).some((role) => role === "admin" || role === "editor")
);
const isUser = gate(({ req }) => req.user?.collection === "users");

const policy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: isUser,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: isUser,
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
    "admin-kit": { search: isEditor, customizeDashboard: isEditor, openViews: isAdmin },
  },
} as Parameters<typeof defineAccessPolicy>[0]);

const access = { search: isEditor, customizeDashboard: isEditor, openViews: isAdmin };
const dir = mkdtempSync(join(tmpdir(), "admin-kit-refusals-"));
const headers: Record<string, Record<string, string>> = { anonymous: {} };

let payload: Payload;

const send = async (path: string, init: RequestInit = {}) => {
  const response = await handleEndpoints({
    config: payload.config,
    request: new Request(`http://localhost/api${path}`, init),
  });
  return { status: response.status, body: (await response.json()) as Record<string, unknown> };
};

const read = (who: string, path: string) => send(path, { headers: headers[who] });

const write = (who: string, body: string, contentType = "application/json") =>
  send(SETTINGS, {
    method: "POST",
    headers: { ...headers[who], "content-type": contentType },
    body,
  });

const storedLayouts = async () =>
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
            ],
          },
          { slug: "customers", auth: true, fields: [] },
          { slug: "notes", fields: [{ name: "title", type: "text" }] },
          { slug: "margins", fields: [{ name: "title", type: "text" }] },
        ],
        plugins: [
          adminKitPlugin({
            access,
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
              },
              layouts: { default: [{ widget: "notes", width: "small" }] },
            },
          }),
        ],
      })
    ),
  });
  await signIn("customer", "customers");
  await signIn("noRole", "users");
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
  ["an admin's API key", "apiKey", 403],
] as const;

describe.each(REFUSED)("%s", (_label, who, status) => {
  it.each([SEARCH, SETTINGS])(`gets ${status} from GET %s`, async (path) => {
    const answer = await read(who, path);

    expect(answer.status).toBe(status);
    expect(JSON.stringify(answer.body)).not.toMatch(/meridian|widgets/iu);
  });

  it(`gets ${status} from a layout write, and nothing is stored`, async () => {
    const before = await storedLayouts();

    expect((await write(who, '{ "intent": "reset" }')).status).toBe(status);
    expect(await storedLayouts()).toBe(before);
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

    expect((body.widgets as { key: string }[]).map(({ key }) => key)).toEqual(["notes"]);
    expect((await write("editor", '{ "intent": "show", "widget": "margins" }')).status).toBe(400);
  });

  it("is refused a layout write that is not JSON, too large or not an intent", async () => {
    const before = await storedLayouts();

    expect((await write("editor", "intent=reset", "text/plain")).status).toBe(415);
    expect((await write("editor", "{ intent:")).status).toBe(400);
    expect((await write("editor", '{ "intent": "flip" }')).status).toBe(400);
    const huge = JSON.stringify({ intent: "reset", padding: "x".repeat(5_000_000) });
    expect((await write("editor", huge)).status).toBe(413);
    expect(await storedLayouts()).toBe(before);
  });

  it("is told which capabilities they hold", async () => {
    expect((await read("editor", "/admin-kit/capabilities")).body).toEqual({
      search: true,
      customizeDashboard: true,
      openViews: false,
    });
    expect((await read("noRole", "/admin-kit/capabilities")).body).toEqual({
      search: false,
      customizeDashboard: false,
      openViews: false,
    });
  });
});

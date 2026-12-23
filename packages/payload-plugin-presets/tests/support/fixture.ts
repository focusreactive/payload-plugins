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

import { presetsPlugin } from "../../src/plugin";

export type Role = "admin" | "editor" | "author" | "viewer";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role as Role)));

const isAdmin = hasRole("admin");
const isEditor = hasRole("admin", "editor");
const isAuthor = hasRole("admin", "editor", "author");
const readsTemplates = hasRole("admin", "editor", "viewer");
const isStaff = gate(({ req }) => req.user?.collection === "users");

export const policy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: isStaff,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: isStaff,
    },
    customers: { create: nobody, read: nobody, update: nobody, delete: nobody, admin: nobody },
    pages: {
      create: isAuthor,
      read: isStaff,
      update: isAuthor,
      delete: isAdmin,
      readVersions: isStaff,
      fields: { "layout.hero.script": { create: isAdmin } },
    },
    tenants: { create: isAdmin, read: isStaff, update: isAdmin, delete: isAdmin },
    landings: { create: isAuthor, read: isStaff, update: isAuthor, delete: isAdmin },
    media: { create: isAdmin, read: isStaff, update: isAdmin, delete: isAdmin },
    presets: { create: isEditor, read: isStaff, update: isEditor, delete: isEditor },
    "page-templates": {
      create: isEditor,
      read: readsTemplates,
      update: isEditor,
      delete: isEditor,
    },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {},
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    "presets-plugin": {},
  },
});

export const FAILING_TITLE = "boom";

export const TENANT_HEADER = "x-tenant";

const tenantOfTheRequest = ({ req }: { req: PayloadRequest }) => {
  const tenant = Number(req.headers.get(TENANT_HEADER));
  return Number.isSafeInteger(tenant) && tenant > 0 ? tenant : undefined;
};

export const COPYING_TITLE = "copied on save";

export const COPY_TITLE = "the copy";

export const queriesOfTheLastPage: { beforeValidate?: unknown; afterChange?: unknown } = {};

const config = (dir: string, url: string) =>
  buildConfig({
    secret: "presets-integration-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url }, transactionOptions: {} }),
    admin: { user: "users" },
    localization: { locales: ["en", "es"], defaultLocale: "en" },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [
          {
            name: "roles",
            type: "select",
            hasMany: true,
            options: ["admin", "editor", "author", "viewer"],
          },
        ],
      },
      { slug: "customers", auth: true, fields: [] },
      { slug: "tenants", fields: [{ name: "name", type: "text" }] },
      {
        slug: "landings",
        fields: [
          {
            name: "tenant",
            type: "relationship",
            relationTo: "tenants",
            defaultValue: tenantOfTheRequest,
          },
          {
            name: "layout",
            type: "blocks",
            blocks: [{ slug: "hero", fields: [{ name: "heading", type: "text" }] }],
          },
        ],
      },
      { slug: "media", upload: { staticDir: join(dir, "media") }, fields: [] },
      {
        slug: "pages",
        versions: { drafts: { autosave: true } },
        hooks: {
          beforeValidate: [
            ({ data, req }) => {
              queriesOfTheLastPage.beforeValidate = { ...req.query };
              return data;
            },
          ],
          afterChange: [
            async ({ doc, req }) => {
              queriesOfTheLastPage.afterChange = { ...req.query };
              if (doc.title === FAILING_TITLE) throw new Error(`${FAILING_TITLE} was refused`);
              if (doc.title === COPYING_TITLE) {
                await req.payload.create({
                  collection: "pages",
                  data: { title: COPY_TITLE },
                  draft: true,
                  req,
                });
              }
              return doc;
            },
          ],
        },
        fields: [
          { name: "title", type: "text" },
          {
            type: "tabs",
            tabs: [
              {
                label: "Hero",
                fields: [
                  {
                    name: "hero",
                    type: "blocks",
                    localized: true,
                    blocks: [{ slug: "heroBanner", fields: [{ name: "heading", type: "text" }] }],
                  },
                ],
              },
              {
                label: "Content",
                fields: [
                  {
                    name: "layout",
                    type: "blocks",
                    blocks: [
                      {
                        slug: "hero",
                        fields: [
                          { name: "heading", type: "text" },
                          { name: "script", type: "text" },
                          { name: "variant", type: "text", defaultValue: () => "plain" },
                        ],
                      },
                      {
                        slug: "cards",
                        fields: [
                          {
                            name: "items",
                            type: "array",
                            fields: [{ name: "label", type: "text" }],
                          },
                          {
                            name: "children",
                            type: "blocks",
                            blocks: [{ slug: "card", fields: [{ name: "text", type: "text" }] }],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    ],
    plugins: [
      presetsPlugin({
        access: policy.plugins["presets-plugin"],
        pageTemplates: {
          collections: ["pages", "landings"],
          overrides: {
            fields: (defaults) => [
              ...defaults,
              { name: "tenant", type: "relationship", relationTo: "tenants" },
            ],
          },
        },
      }),
    ],
  });

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (): Promise<Booted> => {
  const dir = mkdtempSync(join(tmpdir(), "presets-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`[presets integration] database ${url}\n`);
  const built = await withAccessPolicy(policy, config(dir, url));
  const payload = await getPayload({ config: built });
  return {
    payload,
    request: (path, init) =>
      handleEndpoints({ config: built, request: new Request(`http://localhost/api${path}`, init) }),
    cleanup: async () => {
      await payload.db.destroy?.();
      rmSync(dir, { recursive: true, force: true });
    },
  };
};

export const PASSWORD = "integration-password-1";

export const send = (
  body: unknown,
  headers: Record<string, string> = {},
  method = "PATCH"
): RequestInit => ({
  method,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

export const createUser = (
  payload: Payload,
  collection: "users" | "customers",
  email: string,
  roles: Role[] = []
) =>
  payload.create({
    collection,
    data: { email, password: PASSWORD, ...(collection === "users" ? { roles } : {}) } as never,
    overrideAccess: true,
  });

export const login = async (booted: Booted, collection: "users" | "customers", email: string) => {
  const response = await booted.request(
    `/${collection}/login`,
    send({ email, password: PASSWORD }, {}, "POST")
  );
  const { token } = (await response.json()) as { token?: string };
  if (!token) {
    throw new Error(`login failed for ${email}: ${response.status}`);
  }
  return { authorization: `JWT ${token}` };
};

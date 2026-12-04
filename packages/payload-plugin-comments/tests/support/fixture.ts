import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  or,
  withAccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import {
  buildConfig,
  type CollectionConfig,
  type Config,
  getPayload,
  type GlobalConfig,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
  type Where,
} from "payload";

import { commentsPlugin } from "../../src/plugin";
import type { CommentsPluginConfig } from "../../src/types";

export type Role = "admin" | "editor" | "viewer" | "suspended";

export const PASSWORD = "integration-password-1";
export const SERVER_URL = "http://localhost:3000";

const rolesOf = (req: PayloadRequest, staff: string): readonly string[] =>
  req.user?.collection === staff ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const tenantsOf = (req: PayloadRequest) =>
  ((req.user as { tenants?: { tenant: number | { id: number } }[] }).tenants ?? []).map((row) =>
    typeof row.tenant === "object" ? row.tenant.id : row.tenant
  );

const accessFor = (staff: string) => {
  const hasRole = (...roles: Role[]) =>
    gate(({ req }) => rolesOf(req, staff).some((role) => roles.includes(role as Role)));
  const isStaff = gate(({ req }) => req.user?.collection === staff);
  const isPanel = gate(
    ({ req }) => req.user?.collection === staff && !rolesOf(req, staff).includes("suspended")
  );
  return {
    hasRole,
    isStaff,
    isPanel,
    isAdmin: hasRole("admin"),
    capabilities: {
      view: hasRole("admin", "editor", "viewer"),
      comment: hasRole("admin", "editor"),
      resolve: hasRole("admin", "editor"),
      moderate: hasRole("admin"),
    },
  };
};

const locked = { create: nobody, read: nobody, update: nobody, delete: nobody };
const internal = {
  "payload-kv": "payload-default",
  "payload-locked-documents": "payload-default",
  "payload-preferences": "payload-default",
} as const;

const tenantAccess = accessFor("users");

const readablePages = or(
  tenantAccess.isAdmin,
  filter(({ req }): Where | false =>
    req.user?.collection === "users"
      ? { and: [{ hidden: { not_equals: true } }, { tenant: { in: tenantsOf(req) } }] }
      : false
  )
);

export const tenantPolicy = defineAccessPolicy({
  collections: {
    users: {
      create: tenantAccess.isAdmin,
      read: tenantAccess.isStaff,
      update: tenantAccess.isAdmin,
      delete: tenantAccess.isAdmin,
      unlock: tenantAccess.isAdmin,
      admin: tenantAccess.isPanel,
    },
    customers: {
      create: nobody,
      read: filter(({ req }) =>
        req.user?.collection === "customers" ? { id: { equals: req.user.id } } : false
      ),
      update: nobody,
      delete: nobody,
      admin: nobody,
    },
    tenants: {
      create: tenantAccess.isAdmin,
      read: tenantAccess.isStaff,
      update: tenantAccess.isAdmin,
      delete: tenantAccess.isAdmin,
    },
    pages: {
      create: tenantAccess.isAdmin,
      read: readablePages,
      update: tenantAccess.isAdmin,
      delete: tenantAccess.isAdmin,
    },
    secrets: {
      create: tenantAccess.isAdmin,
      read: tenantAccess.isStaff,
      update: tenantAccess.isAdmin,
      delete: tenantAccess.isAdmin,
    },
    comments: locked,
    "comment-reads": locked,
    ...internal,
    "payload-migrations": {
      create: nobody,
      read: tenantAccess.isAdmin,
      update: nobody,
      delete: nobody,
    },
  },
  globals: {
    settings: { read: tenantAccess.isStaff, update: tenantAccess.isAdmin },
    vault: { read: tenantAccess.isAdmin, update: tenantAccess.isAdmin },
    footer: { read: tenantAccess.isStaff, update: tenantAccess.isAdmin },
  },
  jobs: { run: tenantAccess.isAdmin, queue: tenantAccess.isAdmin, cancel: tenantAccess.isAdmin },
  plugins: { "comments-plugin": tenantAccess.capabilities },
});

const tenantCollections: CollectionConfig[] = [
  {
    slug: "users",
    auth: true,
    fields: [
      { name: "name", type: "text" },
      {
        name: "roles",
        type: "select",
        hasMany: true,
        options: ["admin", "editor", "viewer", "suspended"],
      },
      {
        name: "tenants",
        type: "array",
        fields: [{ name: "tenant", type: "relationship", relationTo: "tenants" }],
      },
    ],
  },
  { slug: "customers", auth: true, fields: [] },
  { slug: "tenants", fields: [{ name: "name", type: "text" }] },
  {
    slug: "pages",
    fields: [
      { name: "title", type: "text" },
      { name: "hidden", type: "checkbox" },
      { name: "tenant", type: "relationship", relationTo: "tenants" },
    ],
  },
  { slug: "secrets", fields: [{ name: "title", type: "text" }] },
];

const globals: GlobalConfig[] = [
  { slug: "settings", fields: [{ name: "title", type: "text" }] },
  { slug: "vault", fields: [{ name: "title", type: "text" }] },
  { slug: "footer", fields: [{ name: "title", type: "text" }] },
];

export const tenantOptions = (
  extra: Partial<CommentsPluginConfig> = {}
): Parameters<typeof commentsPlugin>[0] => ({
  collections: [{ slug: "pages", titleField: "title" }],
  globals: ["settings", "vault"],
  usernameFieldPath: "name",
  tenant: {
    enabled: true,
    collectionSlug: "tenants",
    documentTenantField: "tenant",
    userHasAccessToAllTenants: (user) =>
      ((user as { roles?: string[] }).roles ?? []).includes("admin"),
  },
  access: tenantPolicy.plugins["comments-plugin"],
  ...extra,
});

const editorsAccess = accessFor("editors");

export const editorsPolicy = defineAccessPolicy({
  collections: {
    editors: {
      create: editorsAccess.isAdmin,
      read: editorsAccess.isStaff,
      update: editorsAccess.isAdmin,
      delete: editorsAccess.isAdmin,
      unlock: editorsAccess.isAdmin,
      admin: editorsAccess.isPanel,
    },
    users: {
      create: nobody,
      read: filter(({ req }) =>
        req.user?.collection === "users" ? { id: { equals: req.user.id } } : false
      ),
      update: nobody,
      delete: nobody,
      admin: nobody,
    },
    pages: {
      create: editorsAccess.isAdmin,
      read: editorsAccess.isStaff,
      update: editorsAccess.isAdmin,
      delete: editorsAccess.isAdmin,
    },
    comments: locked,
    "comment-reads": locked,
    ...internal,
    "payload-migrations": {
      create: nobody,
      read: editorsAccess.isAdmin,
      update: nobody,
      delete: nobody,
    },
  },
  globals: {},
  jobs: { run: editorsAccess.isAdmin, queue: editorsAccess.isAdmin, cancel: editorsAccess.isAdmin },
  plugins: { "comments-plugin": editorsAccess.capabilities },
});

const editorsCollections: CollectionConfig[] = [
  {
    slug: "editors",
    auth: true,
    fields: [
      { name: "displayName", type: "text" },
      {
        name: "roles",
        type: "select",
        hasMany: true,
        options: ["admin", "editor", "viewer", "suspended"],
      },
    ],
  },
  { slug: "users", auth: true, fields: [{ name: "displayName", type: "text" }] },
  { slug: "pages", fields: [{ name: "title", type: "text" }] },
];

export interface Fixture {
  policy: typeof tenantPolicy | typeof editorsPolicy;
  config: (dir: string) => Config;
}

const baseConfig = (dir: string): Omit<Config, "collections"> => ({
  secret: "comments-integration-secret",
  serverURL: SERVER_URL,
  telemetry: false,
  typescript: { autoGenerate: false },
  db: sqliteAdapter({ client: { url: `file:${join(dir, "test.db")}` } }),
  localization: { locales: ["en", "de"], defaultLocale: "en" },
});

export const tenantFixture = (extra: Partial<CommentsPluginConfig> = {}): Fixture => ({
  policy: tenantPolicy,
  config: (dir) => ({
    ...baseConfig(dir),
    admin: { user: "users" },
    collections: tenantCollections,
    globals,
    plugins: [commentsPlugin(tenantOptions(extra))],
  }),
});

export const editorsFixture = (overrides?: CommentsPluginConfig["overrides"]): Fixture => ({
  policy: editorsPolicy,
  config: (dir) => ({
    ...baseConfig(dir),
    admin: { user: "editors" },
    collections: editorsCollections,
    plugins: [
      commentsPlugin({
        collections: [{ slug: "pages", titleField: "title" }],
        usernameFieldPath: "displayName",
        overrides,
        access: editorsPolicy.plugins["comments-plugin"],
      }),
    ],
  }),
});

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (fixture: Fixture = tenantFixture()): Promise<Booted> => {
  const dir = mkdtempSync(join(tmpdir(), "comments-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`[comments integration] database ${url}\n`);
  const config = await withAccessPolicy(fixture.policy, buildConfig(fixture.config(dir)));
  const payload = await getPayload({ config });
  return {
    payload,
    request: (path, init) =>
      handleEndpoints({ config, request: new Request(`http://localhost/api${path}`, init) }),
    cleanup: async () => {
      await payload.db.destroy?.();
      rmSync(dir, { recursive: true, force: true });
    },
  };
};

export const json = (
  body: unknown,
  headers: Record<string, string> = {},
  method = "POST"
): RequestInit => ({
  method,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

export const createStaff = (
  payload: Payload,
  collection: "users" | "editors",
  data: { email: string; roles: Role[]; name?: string; displayName?: string; tenants?: number[] }
) =>
  payload.create({
    collection: collection as never,
    data: {
      ...data,
      password: PASSWORD,
      tenants: data.tenants?.map((tenant) => ({ tenant })),
    } as never,
    overrideAccess: true,
  }) as Promise<{ id: number }>;

export const login = async (booted: Booted, collection: string, email: string) => {
  const response = await booted.request(
    `/${collection}/login`,
    json({ email, password: PASSWORD })
  );
  const { token } = (await response.json()) as { token?: string };
  if (!token) {
    throw new Error(`login failed for ${email}: ${response.status}`);
  }
  return { authorization: `JWT ${token}` };
};

export const call = (
  booted: Booted,
  path: string,
  body: unknown,
  headers: Record<string, string> = {}
) => booted.request(`/comments-plugin${path}`, json(body, headers));

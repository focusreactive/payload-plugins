import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  and,
  anyone,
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
  handleEndpoints,
  type Payload,
  type PayloadRequest,
} from "payload";

import { payloadGlobalAdapter } from "../../src/adapters/payloadGlobal";
import { abTestingPlugin } from "../../src/plugin";

export type Role = "admin" | "editor" | "viewer";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role as Role)));

const isAdmin = hasRole("admin");
const isEditor = hasRole("admin", "editor");
const isStaff = gate(({ req }) => req.user?.collection === "users");
const ownPages = filter(({ req }) =>
  req.user?.collection === "users" ? { owner: { equals: req.user.id } } : false
);
const ownCustomer = filter(({ req }) =>
  req.user?.collection === "customers" ? { id: { equals: req.user.id } } : false
);
const editsOwnPages = or(isAdmin, and(isEditor, ownPages));

export const policy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: isStaff,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: isStaff,
      fields: { roles: { update: isAdmin } },
    },
    customers: { create: nobody, read: ownCustomer, update: nobody, delete: nobody, admin: nobody },
    pages: {
      create: isEditor,
      read: isStaff,
      update: editsOwnPages,
      delete: editsOwnPages,
      readVersions: isStaff,
    },
    articles: { create: isEditor, read: isStaff, update: isEditor, delete: isAdmin },
    media: { create: isEditor, read: anyone, update: isEditor, delete: isAdmin },
    "ab-experiments": { create: nobody, read: isStaff, update: nobody, delete: nobody },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    _abManifest: { read: anyone, update: nobody },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: { ab: { createVariant: isEditor, splitTraffic: isAdmin } },
});

export const collections = (dir: string): CollectionConfig[] => [
  {
    slug: "users",
    auth: true,
    fields: [
      { name: "roles", type: "select", hasMany: true, options: ["admin", "editor", "viewer"] },
    ],
  },
  { slug: "customers", auth: true, fields: [] },
  {
    slug: "pages",
    versions: { drafts: true },
    fields: [
      { name: "title", type: "text", localized: true },
      { name: "slug", type: "text", unique: true },
      { name: "owner", type: "number" },
      { name: "tenant", type: "text" },
    ],
  },
  { slug: "articles", fields: [{ name: "slug", type: "text" }] },
  {
    slug: "media",
    upload: { staticDir: join(dir, "media") },
    fields: [{ name: "slug", type: "text" }],
  },
];

export const abOptions = {
  collections: {
    pages: {
      tenantField: "tenant",
      generatePath: ({ doc, locale }: { doc: Record<string, unknown>; locale?: string }) =>
        typeof doc.slug === "string" ? `/${locale}/${doc.slug.replace(/~.*$/u, "")}` : null,
    },
  },
  storage: payloadGlobalAdapter(),
  access: policy.plugins.ab,
};

export const fixtureConfig = (dir: string, extend: (config: Config) => Config = (c) => c) =>
  buildConfig(
    extend({
      secret: "ab-integration-secret",
      telemetry: false,
      typescript: { autoGenerate: false },
      db: sqliteAdapter({ client: { url: `file:${join(dir, "test.db")}` } }),
      admin: { user: "users" },
      localization: { locales: ["en", "de"], defaultLocale: "en" },
      collections: collections(dir),
      plugins: [abTestingPlugin(abOptions)],
    })
  );

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const temporaryDirectory = () => mkdtempSync(join(tmpdir(), "ab-int-"));

export const boot = async (): Promise<Booted> => {
  const dir = temporaryDirectory();
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  const config = await withAccessPolicy(policy, fixtureConfig(dir));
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

export const PASSWORD = "integration-password-1";

export const json = (
  body: unknown,
  headers: Record<string, string> = {},
  method = "POST"
): RequestInit => ({
  method,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

export const createUser = (payload: Payload, email: string, roles: Role[]) =>
  payload.create({
    collection: "users",
    data: { email, password: PASSWORD, roles } as never,
    overrideAccess: true,
  });

export const login = async (booted: Booted, collection: "users" | "customers", email: string) => {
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

export const manifestOf = async (payload: Payload) =>
  ((await payload.findGlobal({ slug: "_abManifest" as never })) as { manifest?: unknown })
    .manifest as Record<
    string,
    { bucket: string; rewritePath: string; passPercentage: number }[]
  > | null;

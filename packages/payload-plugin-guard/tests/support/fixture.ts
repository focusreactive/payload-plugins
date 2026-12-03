import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { sqliteAdapter } from "@payloadcms/db-sqlite";
import {
  buildConfig,
  type CollectionConfig,
  type Config,
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
  type SanitizedConfig,
} from "payload";

import {
  and,
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  or,
  withAccessPolicy,
} from "../../src";
import { MACHINE_SECRET, notesPlugin } from "./notesPlugin";

type Role = "admin" | "editor" | "viewer";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role as Role)));

export const isAdmin = hasRole("admin");
export const isEditor = hasRole("admin", "editor");
export const isStaff = gate(({ req }) => req.user?.collection === "users");
const ownPages = filter(({ req }) =>
  req.user?.collection === "users" ? { owner: { equals: req.user.id } } : false
);
const ownCustomer = filter(({ req }) =>
  req.user?.collection === "customers" ? { id: { equals: req.user.id } } : false
);
export const pagesRead = or(isAdmin, and(isStaff, ownPages));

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
    customers: {
      create: nobody,
      read: ownCustomer,
      update: nobody,
      delete: nobody,
      admin: nobody,
    },
    pages: {
      create: isEditor,
      read: pagesRead,
      update: or(isAdmin, and(isEditor, ownPages)),
      delete: isAdmin,
      readVersions: pagesRead,
      fields: { secretNote: { read: isAdmin } },
    },
    "notes-log": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    settings: { read: anyone, update: isAdmin, readVersions: isAdmin },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: { notes: { publish: isEditor, read: isStaff } },
});

export type FixturePolicy = typeof policy;

export const baseCollections = (): CollectionConfig[] => [
  {
    slug: "users",
    auth: { useAPIKey: true },
    fields: [
      {
        name: "roles",
        type: "select",
        hasMany: true,
        options: ["admin", "editor", "viewer"],
      },
      { name: "name", type: "text" },
    ],
  },
  { slug: "customers", auth: true, fields: [{ name: "name", type: "text" }] },
  {
    slug: "pages",
    versions: { drafts: true },
    fields: [
      { name: "title", type: "text" },
      { name: "owner", type: "number" },
      { name: "secretNote", type: "text" },
    ],
  },
];

export interface BootOptions {
  policy?: Parameters<typeof withAccessPolicy>[0];
  policyOptions?: Parameters<typeof withAccessPolicy>[2];
  extend?: (config: Config) => Config;
  afterPolicy?: (config: SanitizedConfig) => SanitizedConfig;
}

export const buildFixtureConfig = (dir: string, options: BootOptions = {}) => {
  const config: Config = {
    secret: "guard-integration-secret",
    telemetry: false,
    typescript: {
      autoGenerate: false,
      outputFile: join(import.meta.dirname, "../payload-types.ts"),
    },
    db: sqliteAdapter({ client: { url: `file:${join(dir, "test.db")}` } }),
    admin: { user: "users" },
    collections: baseCollections(),
    globals: [{ slug: "settings", versions: true, fields: [{ name: "siteName", type: "text" }] }],
    plugins: [notesPlugin({ access: policy.plugins.notes, secret: MACHINE_SECRET })],
  };
  return buildConfig(options.extend ? options.extend(config) : config);
};

export const temporaryDirectory = () => mkdtempSync(join(tmpdir(), "guard-int-"));

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const bootFixture = async (options: BootOptions = {}): Promise<Booted> => {
  const dir = temporaryDirectory();
  const applied = await withAccessPolicy(
    options.policy ?? policy,
    buildFixtureConfig(dir, options),
    options.policyOptions
  );
  const config = options.afterPolicy ? options.afterPolicy(applied) : applied;
  const payload = await getPayload({ config }).catch((error: unknown) => {
    rmSync(dir, { recursive: true, force: true });
    throw error;
  });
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

export const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: "POST",
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

export const PASSWORD = "integration-password-1";

export const createUser = (payload: Payload, email: string, roles: Role[], extra = {}) =>
  payload.create({
    collection: "users",
    data: { email, password: PASSWORD, roles, ...extra },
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

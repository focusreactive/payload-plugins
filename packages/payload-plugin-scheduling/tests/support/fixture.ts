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
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
  type SanitizedConfig,
} from "payload";

import { schedulePublicationPlugin } from "../../src";

export const SECRET = "scheduling-integration-secret";

export type Role = "admin" | "editor" | "viewer";

const userOf = (req: PayloadRequest) =>
  req.user?.collection === "users"
    ? (req.user as { roles?: string[]; suspended?: boolean })
    : undefined;

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => (userOf(req)?.roles ?? []).some((role) => roles.includes(role as Role)));

const isAdmin = hasRole("admin");
const isEditor = hasRole("admin", "editor");
const isStaff = hasRole("admin", "editor", "viewer");
const mayOpenTheAdmin = gate(
  ({ req }) => (userOf(req)?.roles ?? []).length > 0 && !userOf(req)?.suspended
);

export const policy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: isStaff,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: mayOpenTheAdmin,
    },
    customers: { create: nobody, read: nobody, update: nobody, delete: nobody, admin: nobody },
    pages: {
      create: isEditor,
      read: isStaff,
      update: isEditor,
      delete: isAdmin,
      readVersions: isStaff,
    },
    "payload-jobs": "payload-default",
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    settings: { read: isStaff, update: isAdmin, readVersions: isStaff },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: { "scheduled-publish": {} },
});

const config = (url: string, secret: string) =>
  buildConfig({
    secret: "scheduling-integration-payload-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url } }),
    admin: { user: "users" },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [
          {
            name: "roles",
            type: "select",
            hasMany: true,
            options: ["admin", "editor", "viewer"],
          },
          { name: "suspended", type: "checkbox" },
        ],
      },
      { slug: "customers", auth: true, fields: [] },
      { slug: "pages", fields: [{ name: "title", type: "text" }], versions: { drafts: true } },
    ],
    globals: [
      { slug: "settings", fields: [{ name: "name", type: "text" }], versions: { drafts: true } },
    ],
    plugins: [
      schedulePublicationPlugin({
        collections: ["pages"],
        globals: ["settings"],
        secret,
        access: policy.plugins["scheduled-publish"],
      }),
    ],
  });

export interface Booted {
  config: SanitizedConfig;
  key: string;
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (secret = SECRET): Promise<Booted> => {
  const dir = mkdtempSync(join(tmpdir(), "scheduling-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`[scheduling integration] database ${url}\n`);
  const built = await withAccessPolicy(policy, config(url, secret));
  const key = `scheduling-${dir}`;
  const payload = await getPayload({ config: built, key });
  return {
    config: built,
    key,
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

export const createUser = (
  payload: Payload,
  collection: "users" | "customers",
  email: string,
  data: { roles?: Role[]; suspended?: boolean } = {}
) =>
  payload.create({
    collection,
    data: { email, password: PASSWORD, ...data } as never,
    overrideAccess: true,
  }) as Promise<{ id: number | string }>;

export const login = async (booted: Booted, collection: "users" | "customers", email: string) => {
  const response = await booted.request(`/${collection}/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password: PASSWORD }),
  });
  const { token } = (await response.json()) as { token?: string };
  if (!token) {
    throw new Error(`login failed for ${email}: ${response.status}`);
  }
  return { authorization: `JWT ${token}` };
};

export const requestOf = async (payload: Payload, collection: string, id: number | string) => {
  const user = await payload.findByID({
    collection: collection as "users",
    id,
    overrideAccess: true,
  });
  return createLocalReq({ user: { ...user, collection } as never }, payload);
};

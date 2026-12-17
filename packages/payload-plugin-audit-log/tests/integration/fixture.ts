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
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
  type TypedUser,
} from "payload";

import { auditLogPlugin } from "../../src/plugin";

export type Role = "admin" | "editor" | "viewer";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role as Role)));

const isAdmin = hasRole("admin");
const isEditor = hasRole("admin", "editor");
const isStaff = hasRole("admin", "editor", "viewer");
const ownEvents = filter(({ req }) =>
  rolesOf(req).includes("editor") && req.user
    ? { "actor.docId": { equals: String(req.user.id) } }
    : false
);
const ownCustomer = filter(({ req }) =>
  req.user?.collection === "customers" ? { id: { equals: req.user.id } } : false
);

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
    posts: {
      create: isStaff,
      read: isStaff,
      update: isStaff,
      delete: isEditor,
      readVersions: isStaff,
    },
    "audit-events": {
      create: nobody,
      read: or(isAdmin, ownEvents),
      update: nobody,
      delete: nobody,
    },
    "payload-jobs": "payload-default",
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: { "payload-jobs-stats": { read: nobody, update: nobody } },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: { "audit-log": { export: isEditor } },
});

export const PASSWORD = "integration-password-1";

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (): Promise<Booted> => {
  const dir = mkdtempSync(join(tmpdir(), "audit-log-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`audit-log integration database: ${url}\n`);
  const config = await withAccessPolicy(
    policy,
    buildConfig({
      secret: "audit-log-integration-secret",
      telemetry: false,
      typescript: { autoGenerate: false },
      db: sqliteAdapter({ client: { url } }),
      admin: { user: "users" },
      collections: [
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
          ],
        },
        { slug: "customers", auth: true, fields: [] },
        {
          slug: "posts",
          admin: { useAsTitle: "title" },
          versions: { drafts: { autosave: true } },
          fields: [
            { name: "title", type: "text" },
            { name: "data", type: "json" },
          ],
        },
      ],
      plugins: [auditLogPlugin({ retention: { days: 30 }, access: policy.plugins["audit-log"] })],
    })
  );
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

export const createUser = async (payload: Payload, email: string, roles: Role[]) =>
  (await payload.create({
    collection: "users",
    data: { email, password: PASSWORD, roles } as never,
    overrideAccess: true,
  })) as unknown as TypedUser;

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

export type EventRow = Record<string, any>;

export const auditEvents = async (payload: Payload, action?: string): Promise<EventRow[]> => {
  const { docs } = await payload.find({
    collection: "audit-events",
    where: action ? { action: { equals: action } } : {},
    sort: ["occurredAt", "id"],
    limit: 0,
    pagination: false,
    depth: 0,
    overrideAccess: true,
  });
  return docs as EventRow[];
};

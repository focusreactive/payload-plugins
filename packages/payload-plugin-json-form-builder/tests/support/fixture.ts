import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  anyone,
  defineAccessPolicy,
  gate,
  nobody,
  withAccessPolicy,
} from "@focus-reactive/payload-plugin-guard";
import { sqliteAdapter } from "@payloadcms/db-sqlite";
import {
  buildConfig,
  type Config,
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
} from "payload";

import { jsonField } from "../../src/field/index";
import { text } from "../../src/field/shapes";
import { jsonFormPlugin } from "../../src/plugin";

export type Role = "admin" | "editor" | "viewer";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role as Role)));

const isAdmin = hasRole("admin");
const isEditor = hasRole("admin", "editor");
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
    pages: { create: isEditor, read: anyone, update: isEditor, delete: isAdmin },
    "open-pages": { create: anyone, read: anyone, update: nobody, delete: nobody },
    media: { create: isAdmin, read: isStaff, update: isAdmin, delete: isAdmin },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    "json-form": { read: isStaff, update: isEditor },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    "json-form-builder": { build: isAdmin, mcp: { build: isAdmin } },
  },
});

export type McpTool = {
  name: string;
  handler: (
    args: Record<string, unknown>,
    req: PayloadRequest
  ) => Promise<{ content: { text: string }[]; isError?: boolean }>;
};

export const mcpOptions: {
  mcp?: { tools?: McpTool[]; serverOptions?: { instructions?: string } };
} = {};

const fakeMcpPlugin = Object.assign((config: Config) => config, {
  slug: "@payloadcms/plugin-mcp",
  options: mcpOptions,
});

const config = (url: string) =>
  buildConfig({
    secret: "json-form-integration-secret",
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
        ],
      },
      { slug: "customers", auth: true, fields: [] },
      {
        slug: "media",
        fields: [
          { name: "filename", type: "text" },
          { name: "alt", type: "text" },
        ],
      },
      {
        slug: "pages",
        fields: [
          { name: "title", type: "text" },
          jsonField({ name: "settings", shares: true }),
          { name: "dates", type: "array", fields: [jsonField({ name: "settings" })] },
          {
            name: "days",
            type: "array",
            fields: [{ name: "slots", type: "array", fields: [jsonField({ name: "settings" })] }],
          },
        ],
      },
      {
        slug: "open-pages",
        fields: [jsonField({ name: "settings" })],
      },
    ],
    plugins: [
      jsonFormPlugin({
        library: true,
        uploads: "media",
        access: policy.plugins["json-form-builder"],
        shapes: { address: [text("street")] },
      }),
      fakeMcpPlugin,
    ],
  });

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (): Promise<Booted> => {
  const dir = mkdtempSync(join(tmpdir(), "json-form-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`[json-form-builder integration] database ${url}\n`);
  const built = await withAccessPolicy(policy, config(url));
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

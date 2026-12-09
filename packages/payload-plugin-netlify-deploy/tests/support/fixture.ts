import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  and,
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
  type Config,
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
} from "payload";

import { netlifyDeployPlugin } from "../../src/plugin";
import { SITE_DOMAIN } from "./netlify";

export type Role = "admin" | "editor" | "viewer" | "guest";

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
const bookkeeping = { create: nobody, read: nobody, update: nobody, delete: nobody };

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
      create: isEditor,
      read: or(isAdmin, and(isStaff, ownPages)),
      update: isEditor,
      delete: isAdmin,
    },
    "netlify-deploy-locks": bookkeeping,
    "netlify-deploy-builds": bookkeeping,
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {},
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    "netlify-deploy": {
      viewStatus: hasRole("admin", "editor", "viewer"),
      viewLog: isEditor,
      build: isEditor,
      discard: isEditor,
      publish: isAdmin,
      mcp: {
        viewStatus: isEditor,
        viewLog: isEditor,
        build: isEditor,
        discard: isEditor,
        publish: isAdmin,
      },
    },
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
    secret: "netlify-deploy-integration-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url } }),
    admin: { user: "users" },
    collections: [
      {
        slug: "users",
        auth: true,
        admin: { useAsTitle: "name" },
        fields: [
          { name: "name", type: "text" },
          {
            name: "roles",
            type: "select",
            hasMany: true,
            options: ["admin", "editor", "viewer", "guest"],
          },
        ],
      },
      { slug: "customers", auth: true, fields: [] },
      {
        slug: "pages",
        fields: [
          { name: "title", type: "text" },
          { name: "owner", type: "number" },
        ],
      },
    ],
    plugins: [
      netlifyDeployPlugin({
        token: "netlify-test-token",
        site: SITE_DOMAIN,
        collections: ["pages"],
        access: policy.plugins["netlify-deploy"],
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
  const dir = mkdtempSync(join(tmpdir(), "netlify-deploy-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`[netlify-deploy integration] database ${url}\n`);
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

export const json = (
  body: unknown,
  headers: Record<string, string> = {},
  method = "POST"
): RequestInit => ({
  method,
  headers: { "content-type": "application/json", ...headers },
  body: JSON.stringify(body),
});

export const createUser = (
  payload: Payload,
  collection: "users" | "customers",
  email: string,
  data: { name?: string; roles?: Role[] } = {}
) =>
  payload.create({
    collection,
    data: { email, password: PASSWORD, ...data } as never,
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

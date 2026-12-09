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

import { htmlPreviewPlugin } from "../../src/plugin";
import type { HtmlPreviewConfig } from "../../src/types";
import { OTHER_SITE, SITE } from "./site";

export type Role = "admin" | "editor" | "guest";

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
      readVersions: or(isAdmin, and(isStaff, ownPages)),
    },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {},
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: { "html-preview": { preview: isEditor, mcp: { preview: isEditor } } },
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

export const siteUrls = new Map<string, string>();

export const previewOptions = (overrides: Partial<HtmlPreviewConfig> = {}): HtmlPreviewConfig => ({
  collections: ["pages"],
  siteOrigins: [SITE],
  site: ({ id }) => ({
    url: siteUrls.get(String(id)) ?? `${SITE}/pages/${id}`,
    headers: { "X-Preview-Secret": "site-secret" },
  }),
  ...overrides,
});

export const config = (url: string, overrides: Partial<HtmlPreviewConfig> = {}) =>
  buildConfig({
    secret: "html-preview-integration-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url } }),
    admin: { user: "users" },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [
          { name: "roles", type: "select", hasMany: true, options: ["admin", "editor", "guest"] },
        ],
      },
      { slug: "customers", auth: true, fields: [] },
      {
        slug: "pages",
        versions: { drafts: true },
        fields: [
          { name: "title", type: "text" },
          { name: "owner", type: "number" },
          { name: "related", type: "relationship", relationTo: "pages", hasMany: true },
        ],
      },
    ],
    plugins: [
      htmlPreviewPlugin({ ...previewOptions(overrides), access: policy.plugins["html-preview"] }),
      fakeMcpPlugin,
    ],
  });

export { OTHER_SITE };

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (overrides: Partial<HtmlPreviewConfig> = {}): Promise<Booted> => {
  const dir = mkdtempSync(join(tmpdir(), "html-preview-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`[html-preview integration] database ${url}\n`);
  const built = await withAccessPolicy(policy, config(url, overrides));
  const payload = await getPayload({ config: built, key: dir });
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

export const json = (body: unknown, headers: Record<string, string> = {}): RequestInit => ({
  method: "POST",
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
    json({ email, password: PASSWORD })
  );
  const { token } = (await response.json()) as { token?: string };
  if (!token) {
    throw new Error(`login failed for ${email}: ${response.status}`);
  }
  return { authorization: `JWT ${token}` };
};

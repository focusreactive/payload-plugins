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
  type Where,
} from "payload";

import { seoTextField } from "../../../src/fields/seoTextField";
import { seoPlugin } from "../../../src/plugin";
import type { ContentExtractor } from "../../../src/types/config";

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
const ownOrSharedPages = filter(({ req }): Where | false =>
  req.user?.collection === "users"
    ? { or: [{ owner: { equals: req.user.id } }, { shared: { equals: true } }] }
    : false
);
const readPages = or(isAdmin, and(isStaff, ownOrSharedPages));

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
      read: readPages,
      update: or(isAdmin, and(isEditor, ownPages)),
      delete: isAdmin,
      readVersions: readPages,
    },
    "seo-keyphrases": { create: nobody, read: nobody, update: nobody, delete: nobody },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {},
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    seo: {
      viewKeyphrases: hasRole("admin", "editor", "viewer"),
      editKeyphrases: isEditor,
      generate: isEditor,
      mcp: { viewKeyphrases: isStaff, editKeyphrases: isEditor, generate: isEditor },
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

const fakeMcpPlugin = Object.assign((incoming: Config) => incoming, {
  slug: "@payloadcms/plugin-mcp",
  options: mcpOptions,
});

const extractPage: ContentExtractor = async (values, _ctx, { resolveDocs, helpers }) => {
  const related = typeof values.related === "number" ? values.related : undefined;
  const store = related
    ? await resolveDocs([{ collection: "pages", ids: [related], select: ["title"] }])
    : undefined;
  const relatedTitle = related ? store?.get("pages", related)?.title : undefined;

  return helpers.compact([
    helpers.heading(1, String(values.title ?? "")),
    helpers.paragraph(typeof relatedTitle === "string" ? relatedTitle : null),
  ]);
};

export const OPENAI_KEY = "sk-test-not-a-real-key";

const config = (url: string) =>
  buildConfig({
    secret: "seo-integration-secret",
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
            options: ["admin", "editor", "viewer", "guest"],
          },
        ],
      },
      { slug: "customers", auth: true, fields: [] },
      {
        slug: "pages",
        admin: { useAsTitle: "title" },
        versions: { drafts: true },
        fields: [
          { name: "title", type: "text" },
          { name: "owner", type: "number" },
          { name: "shared", type: "checkbox" },
          { name: "related", type: "number" },
          seoTextField({ name: "metaTitle", kind: "title", generateOnPublish: true }),
        ],
      },
    ],
    plugins: [
      seoPlugin({
        collections: [
          { slug: "pages", extractContentPath: "@/seo#extract", serverExtractContent: extractPage },
        ],
        supportedLocales: ["en", "fr"],
        generation: { apiKey: OPENAI_KEY },
        access: policy.plugins.seo,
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
  const dir = mkdtempSync(join(tmpdir(), "seo-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`[seo integration] database ${url}\n`);
  const built = await withAccessPolicy(policy, config(url));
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

export type Who = Role | "customer";

export const signIn = async (booted: Booted) => {
  const { payload } = booted;
  const users = {
    admin: await createUser(payload, "users", "admin@test.local", ["admin"]),
    editor: await createUser(payload, "users", "editor@test.local", ["editor"]),
    viewer: await createUser(payload, "users", "viewer@test.local", ["viewer"]),
    guest: await createUser(payload, "users", "guest@test.local", ["guest"]),
  };
  await createUser(payload, "customers", "customer@test.local");
  const headers: Record<Who, Record<string, string>> = {
    admin: await login(booted, "users", "admin@test.local"),
    editor: await login(booted, "users", "editor@test.local"),
    viewer: await login(booted, "users", "viewer@test.local"),
    guest: await login(booted, "users", "guest@test.local"),
    customer: await login(booted, "customers", "customer@test.local"),
  };
  return { users, headers };
};

export const createPage = async (
  payload: Payload,
  data: { title: string; owner: unknown; shared?: boolean; metaTitle?: string }
) =>
  String(
    (
      await payload.create({
        collection: "pages",
        data: { metaTitle: "Set by hand", ...data, _status: "published" } as never,
        overrideAccess: true,
      })
    ).id
  );

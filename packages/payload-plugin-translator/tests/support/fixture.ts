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
  panelUser,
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

import { collectionLevel, documentLevel, fieldLevel } from "../../src/composition/levels/index.js";
import type { TranslationInput } from "../../src/core/index.js";
import { withAutoTranslate } from "../../src/auto-translate-config.js";
import { translatorPlugin } from "../../src/plugin.js";
import { createPayloadJobsRunner } from "../../src/server/modules/task-runner/index.js";

export type Role = "admin" | "editor" | "translator" | "viewer";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role as Role)));

const isAdmin = hasRole("admin");
const isEditor = hasRole("admin", "editor");
const ownPosts = filter(({ req }) =>
  req.user?.collection === "users" ? { owner: { equals: req.user.id } } : false
);
const ownCustomer = filter(({ req }) =>
  req.user?.collection === "customers" ? { id: { equals: req.user.id } } : false
);
const readsOwnPosts = or(isAdmin, ownPosts);
const editsOwnPosts = or(isAdmin, and(hasRole("editor", "translator"), ownPosts));

export const policy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: panelUser,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: gate(({ req }) => req.user?.collection === "users"),
      fields: { roles: { update: isAdmin } },
    },
    customers: { create: nobody, read: ownCustomer, update: nobody, delete: nobody, admin: nobody },
    posts: {
      create: isEditor,
      read: readsOwnPosts,
      update: editsOwnPosts,
      delete: isAdmin,
      readVersions: readsOwnPosts,
    },
    articles: { create: isEditor, read: panelUser, update: isEditor, delete: isAdmin },
    "translator-provenance": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
    "payload-jobs": "payload-default",
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {},
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    translator: {
      translate: hasRole("admin", "editor", "translator"),
      translateInBulk: isEditor,
      publish: isAdmin,
      manageJobs: isAdmin,
      mcp: "all",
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

const posts: CollectionConfig = {
  slug: "posts",
  versions: { drafts: true },
  fields: [
    { name: "title", type: "text", localized: true },
    { name: "body", type: "textarea", localized: true, maxLength: 1_000_000 },
    { name: "slug", type: "text" },
    { name: "owner", type: "number" },
  ],
};

const articles = withAutoTranslate(
  {
    slug: "articles",
    fields: [{ name: "title", type: "text", localized: true }],
  },
  { targets: ["de"] }
);

export const provider = {
  calls: 0,
  translate: async (input: TranslationInput) => {
    provider.calls += 1;
    return Object.fromEntries(Object.entries(input).map(([key, text]) => [key, `[de] ${text}`]));
  },
};

export const MAX_DOCUMENTS_PER_REQUEST = 3;

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (): Promise<Booted> => {
  const dir = mkdtempSync(join(tmpdir(), "translator-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  console.info(`[translator integration] database ${url}`);
  const config = await withAccessPolicy(
    policy,
    buildConfig({
      secret: "translator-integration-secret",
      telemetry: false,
      typescript: { autoGenerate: false },
      db: sqliteAdapter({ client: { url } }),
      admin: { user: "users" },
      localization: { locales: ["en", "de", "fr"], defaultLocale: "en" },
      collections: [
        {
          slug: "users",
          auth: true,
          fields: [
            {
              name: "roles",
              type: "select",
              hasMany: true,
              options: ["admin", "editor", "translator", "viewer"],
            },
          ],
        },
        { slug: "customers", auth: true, fields: [] },
        posts,
        articles,
      ],
      plugins: [
        translatorPlugin({
          collections: [posts, articles],
          translationProvider: provider,
          runner: createPayloadJobsRunner({ autoRun: false }),
          provenance: true,
          levels: [documentLevel(), collectionLevel(), fieldLevel()],
          maxDocumentsPerRequest: MAX_DOCUMENTS_PER_REQUEST,
          access: policy.plugins.translator,
        }),
        fakeMcpPlugin,
      ],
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

export const createCustomer = (payload: Payload, email: string) =>
  payload.create({
    collection: "customers" as never,
    data: { email, password: PASSWORD } as never,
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

export const createPost = (payload: Payload, owner: number | string, title: string) =>
  payload.create({
    collection: "posts" as never,
    locale: "en",
    data: {
      title,
      body: `${title} body`,
      slug: title.toLowerCase(),
      owner,
      _status: "draft",
    } as never,
    overrideAccess: true,
  }) as Promise<{ id: number }>;

export const readPost = (payload: Payload, id: number, locale: string) =>
  payload.findByID({
    collection: "posts" as never,
    id,
    locale: locale as never,
    draft: true,
    fallbackLocale: false as never,
    overrideAccess: true,
  }) as Promise<{ title?: string | null; body?: string | null; _status?: string }>;

export const translatorJobs = async (payload: Payload) =>
  (
    await payload.find({
      collection: "payload-jobs" as never,
      pagination: false,
      overrideAccess: true,
    })
  ).docs as unknown as {
    id: number;
    hasError?: boolean;
    completedAt?: string | null;
    input: { collection_id?: string; requester?: unknown };
  }[];

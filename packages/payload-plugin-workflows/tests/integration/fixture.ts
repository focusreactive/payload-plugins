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
  createLocalReq,
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
  type TypedUser,
} from "payload";

import { defineWorkflow } from "../../src/define.js";
import { readableWorkflowEvents, readableWorkflowRuns } from "../../src/server/access.js";
import { workflowsPlugin } from "../../src/plugin.js";

export type Role = "admin" | "editor" | "author" | "viewer";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role as Role)));

const isAdmin = hasRole("admin");
const isEditor = hasRole("admin", "editor");
const isWriter = hasRole("admin", "editor", "author");
const isStaff = hasRole("admin", "editor", "author", "viewer");
const ownPages = filter(({ req }) =>
  req.user?.collection === "users" ? { owner: { equals: req.user.id } } : false
);
const ownCustomer = filter(({ req }) =>
  req.user?.collection === "customers" ? { id: { equals: req.user.id } } : false
);
const readsPages = or(isEditor, and(isStaff, ownPages));
const editsPages = or(isAdmin, and(isWriter, ownPages));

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
      create: isWriter,
      read: readsPages,
      update: editsPages,
      delete: isEditor,
      readVersions: isStaff,
    },
    articles: {
      create: isWriter,
      read: readsPages,
      update: editsPages,
      delete: isEditor,
      readVersions: isStaff,
    },
    "workflow-instances": {
      create: nobody,
      read: readableWorkflowRuns,
      update: nobody,
      delete: nobody,
    },
    "workflow-events": {
      create: nobody,
      read: readableWorkflowEvents,
      update: nobody,
      delete: nobody,
    },
    "payload-jobs": "payload-default",
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {},
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    workflows: { view: isWriter, start: isWriter, fire: isWriter, abort: isEditor },
  },
});

/** One stage to act in, then done: the permission matrix's workflow. */
export const matrix = defineWorkflow({
  name: "matrix",
  collections: ["pages"],
  initialStage: "open",
  stages: [
    {
      name: "open",
      actions: [{ name: "finish", status: "done" }],
      transitions: [{ name: "finished", to: "done" }],
    },
    { name: "done" },
  ],
});

/** A review required to publish, with an assignee field and a step reserved for people. */
export const review = defineWorkflow({
  name: "review",
  title: "Review",
  collections: ["pages", "articles"],
  requiredToPublish: "approved",
  initialStage: "review",
  fields: [
    { name: "reviewer", type: "user", input: true },
    { name: "note", type: "text", input: true },
  ],
  stages: [
    {
      name: "review",
      assignee: "reviewer",
      actions: [
        { name: "approve", status: "done", agents: "deny" },
        {
          name: "comment",
          params: [{ name: "text", type: "text" }],
          set: ({ params }) => ({ note: params.text }),
        },
      ],
      transitions: [{ name: "approved", to: "approved" }],
    },
    { name: "approved", title: "Approved" },
  ],
});

export const temporaryDirectory = () => mkdtempSync(join(tmpdir(), "workflows-int-"));

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (): Promise<Booted> => {
  const dir = temporaryDirectory();
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  console.info(`workflows integration database: ${url}`);
  const config = await withAccessPolicy(
    policy,
    buildConfig({
      secret: "workflows-integration-secret",
      telemetry: false,
      typescript: { autoGenerate: false },
      db: sqliteAdapter({ client: { url } }),
      admin: { user: "users" },
      localization: { locales: ["en", "de"], defaultLocale: "en" },
      experimental: { localizeStatus: true },
      collections: [
        {
          slug: "users",
          auth: true,
          fields: [
            {
              name: "roles",
              type: "select",
              hasMany: true,
              options: ["admin", "editor", "author", "viewer"],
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
          ],
        },
        {
          slug: "articles",
          versions: { drafts: { localizeStatus: true } },
          fields: [
            { name: "title", type: "text", localized: true },
            { name: "owner", type: "number" },
          ],
        },
      ],
      plugins: [
        workflowsPlugin({
          workflows: [matrix, review],
          rules: {
            fire: ({ action }) => {
              if (action === "explode") {
                throw new Error("host detail that must stay on the server");
              }
              return true;
            },
          },
          access: policy.plugins.workflows,
        }),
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

export const createPage = async (payload: Payload, owner: TypedUser, title = "Page") =>
  (await payload.create({
    collection: "pages",
    data: { title, owner: owner.id } as never,
    draft: true,
    overrideAccess: true,
  })) as unknown as { id: number };

/** A Local API request acting as `user`, coming in through `strategy` when given. */
export const requestAs = async (payload: Payload, user: TypedUser, strategy?: string) =>
  createLocalReq(
    { user: strategy ? ({ ...user, _strategy: strategy } as TypedUser) : user },
    payload
  );

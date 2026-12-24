import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { abTestingPlugin } from "@focus-reactive/payload-plugin-ab";
import { payloadGlobalAdapter } from "@focus-reactive/payload-plugin-ab/adapters/payload-global";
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
  getPayload,
  handleEndpoints,
  type Payload,
  type PayloadRequest,
} from "payload";

import { analyticsPlugin } from "../../../src/plugin";

export type Role = "admin" | "analyst" | "viewer" | "guest";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] }).roles ?? []) : [];

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => rolesOf(req).some((role) => roles.includes(role as Role)));

const isAdmin = hasRole("admin");
const isStaff = gate(({ req }) => req.user?.collection === "users");
const ownPages = filter(({ req }) =>
  req.user?.collection === "users" ? { owner: { equals: req.user.id } } : false
);
const englishExperiments = filter(({ req }) =>
  rolesOf(req).includes("analyst") ? { locale: { equals: "en" } } : false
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
      create: isAdmin,
      read: or(isAdmin, and(isStaff, ownPages)),
      update: isAdmin,
      delete: isAdmin,
      readVersions: isAdmin,
    },
    "ab-experiments": {
      create: nobody,
      read: or(isAdmin, englishExperiments),
      update: nobody,
      delete: nobody,
    },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: { _abManifest: { read: anyone, update: nobody } },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    ab: { createVariant: isAdmin, splitTraffic: isAdmin },
    analytics: {
      viewAnalytics: hasRole("admin", "analyst", "viewer"),
      viewSessions: hasRole("admin", "analyst"),
      viewAbResults: hasRole("admin", "analyst"),
    },
  },
});

export const CUSTOM_BLOCK = "visits-widget";

const config = (dir: string) =>
  buildConfig({
    secret: "analytics-integration-secret",
    telemetry: false,
    typescript: { autoGenerate: false },
    db: sqliteAdapter({ client: { url: `file:${join(dir, "test.db")}` } }),
    admin: { user: "users" },
    localization: { locales: ["en", "de"], defaultLocale: "en" },
    collections: [
      {
        slug: "users",
        auth: true,
        fields: [
          {
            name: "roles",
            type: "select",
            hasMany: true,
            options: ["admin", "analyst", "viewer", "guest"],
          },
        ],
      },
      { slug: "customers", auth: true, fields: [] },
      {
        slug: "pages",
        versions: { drafts: true },
        fields: [
          { name: "title", type: "text" },
          { name: "slug", type: "text", unique: true },
          { name: "owner", type: "number" },
        ],
      },
    ],
    plugins: [
      abTestingPlugin({
        collections: {
          pages: {
            generatePath: ({ doc, locale }: { doc: Record<string, unknown>; locale?: string }) =>
              typeof doc.slug === "string" ? `/${locale}/${doc.slug}` : null,
          },
        },
        storage: payloadGlobalAdapter(),
        access: policy.plugins.ab,
      }),
      analyticsPlugin({
        ga4: {
          propertyId: "123456",
          measurementId: "G-TEST123",
          serviceAccount: { clientEmail: "test@example.invalid", privateKey: "not-a-key" },
        },
        pages: {
          collections: ["pages"],
          resolvePagePath: (ref) => `/path-of/${ref}`,
        },
        ab: {},
        blocks: {
          [CUSTOM_BLOCK]: {
            component: "./Visits#Visits",
            fetch: async ({ dateRange, req }) => ({ dateRange, user: req.user?.id }),
          },
        },
        access: policy.plugins.analytics,
      }),
    ],
  });

export interface Booted {
  payload: Payload;
  request: (path: string, init?: RequestInit) => Promise<Response>;
  cleanup: () => Promise<void>;
}

export const boot = async (): Promise<Booted> => {
  const dir = mkdtempSync(join(tmpdir(), "analytics-int-"));
  const url = `file:${join(dir, "test.db")}`;
  if (!url.startsWith(`file:${tmpdir()}`)) {
    throw new Error(`refusing to boot on ${url}`);
  }
  process.stdout.write(`[analytics integration] database ${url}\n`);
  const built = await withAccessPolicy(policy, config(dir));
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

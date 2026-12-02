import {
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  panelUser,
} from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

const rolesOf = (req: PayloadRequest): readonly string[] =>
  req.user?.collection === "users" ? ((req.user as { roles?: string[] | null }).roles ?? []) : [];

const isAdmin = gate(({ req }) => rolesOf(req).includes("admin"));
const isEditor = gate(({ req }) =>
  rolesOf(req).some((role) => role === "admin" || role === "editor")
);
const isStaff = panelUser;
const isUser = gate(({ req }) => req.user?.collection === "users");
const ownMcpKeys = filter(({ req }) =>
  req.user?.collection === "users" ? { user: { equals: req.user.id } } : false
);

const awaitingMigration = (plugin: string, endpoints: readonly (readonly [string, string])[]) =>
  endpoints.map(([method, path]) => ({
    method,
    path,
    reason: `${plugin} plugin, awaiting migration to the guard`,
  }));

const staffContent = {
  create: isStaff,
  read: isStaff,
  update: isStaff,
  delete: isStaff,
} as const;

// No `satisfies AccessPolicy<Config>` here: importing payload-types from the config would type the integration specs' own collections against this app's slugs. The boot check still lists any gap.
export const accessPolicy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: isStaff,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      readVersions: isStaff,
      admin: isUser,
      fields: { roles: { create: isAdmin, update: isAdmin } },
    },
    media: { ...staffContent, read: anyone },
    pages: { ...staffContent, readVersions: isStaff },
    articles: { ...staffContent, readVersions: isStaff },
    playground: { ...staffContent, readVersions: isStaff },
    "ab-experiments": { create: nobody, read: isStaff, update: nobody, delete: nobody },
    presets: staffContent,
    comments: staffContent,
    "comment-reads": staffContent,
    "translator-provenance": { create: nobody, read: nobody, update: nobody, delete: nobody },
    // Not migrated yet: the workflows plugin derives read from each subject collection's read, which is isStaff here.
    "workflow-instances": { create: nobody, read: isStaff, update: nobody, delete: nobody },
    "workflow-events": { create: nobody, read: isStaff, update: nobody, delete: nobody },
    "audit-events": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
    "payload-mcp-api-keys": {
      create: isUser,
      read: ownMcpKeys,
      update: ownMcpKeys,
      delete: ownMcpKeys,
      unlock: ownMcpKeys,
      admin: nobody,
      fields: { user: { create: nobody, update: nobody } },
    },
    "payload-kv": "payload-default",
    "payload-jobs": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    header: { read: isStaff, update: isStaff },
    _abManifest: { read: anyone, update: nobody },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    ab: { createVariant: isEditor, splitTraffic: isAdmin },
  },
  allowedEndpoints: [
    ...awaitingMigration("scheduling", [["get", "/scheduled-publish/run"]]),
    ...awaitingMigration(
      "comments",
      [
        "list",
        "create",
        "delete",
        "resolve",
        "mark-read",
        "unread-mentions-count",
        "mentionable-users",
        "document-titles",
        "field-labels",
      ].map((action) => ["post", `/comments-plugin/${action}`] as const)
    ),
    ...awaitingMigration("translator", [
      ["post", "/translate/enqueue"],
      ["post", "/translate/run/:id"],
      ["delete", "/translate/cancel"],
      ["delete", "/translate/cancel-by-collection/:collection_slug"],
      ["get", "/translate/document/:collection_slug/:collection_id"],
      ["get", "/translate/collection/:collection_slug"],
      ["get", "/translate/stale/:collection_slug/:collection_id"],
      ["post", "/translate/stale/dismiss"],
      ["post", "/translate/field"],
    ]),
    ...awaitingMigration(
      "analytics",
      [
        "kpis",
        "top-pages",
        "top-events",
        "top-sources",
        "top-devices",
        "top-countries",
        "lead-actions",
        "sessions",
        "sessions/:id",
        "journeys",
        "ab/kpis",
        "ab/experiments",
        "ab/experiment/header",
        "ab/experiment/exposure",
        "ab/experiment/outcome",
        "ab/experiment/timeseries",
        "ab/experiment/lead-breakdown",
      ].map((report) => ["post", `/analytics/${report}`] as const)
    ),
    ...awaitingMigration("seo", [["post", "/seo/generate"]]),
    {
      method: "get",
      path: "/og",
      reason: "Payload's OG image route, added by @payloadcms/next on the first API request",
    },
    {
      method: "get",
      path: "/mcp",
      reason: "Payload's MCP plugin; it authenticates MCP API keys itself",
    },
    {
      method: "post",
      path: "/mcp",
      reason: "Payload's MCP plugin; it authenticates MCP API keys itself",
    },
  ],
});

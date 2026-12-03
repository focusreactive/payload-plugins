import {
  type AccessPolicy,
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  panelUser,
} from "@focus-reactive/payload-plugin-guard";
import {
  readableWorkflowEvents,
  readableWorkflowRuns,
} from "@focus-reactive/payload-plugin-workflows";
import type { PayloadRequest } from "payload";

import type { Config } from "./payload-types";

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
    presets: { create: isEditor, read: isStaff, update: isEditor, delete: isEditor },
    comments: { create: nobody, read: nobody, update: nobody, delete: nobody },
    "comment-reads": { create: nobody, read: nobody, update: nobody, delete: nobody },
    "translator-provenance": { create: nobody, read: nobody, update: nobody, delete: nobody },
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
    "presets-plugin": {},
    ab: { createVariant: isEditor, splitTraffic: isAdmin },
    "comments-plugin": { view: isEditor, comment: isEditor, resolve: isEditor, moderate: isAdmin },
    analytics: { viewAnalytics: isEditor, viewSessions: isAdmin, viewAbResults: isEditor },
    seo: { viewKeyphrases: isStaff, editKeyphrases: isStaff, generate: isEditor },
    translator: {
      translate: isStaff,
      translateInBulk: isEditor,
      publish: isEditor,
      manageJobs: isAdmin,
    },
    workflows: { view: isStaff, start: isStaff, fire: isStaff, abort: isEditor },
    "audit-log": { export: isAdmin },
  },
  allowedEndpoints: [
    ...awaitingMigration("scheduling", [["get", "/scheduled-publish/run"]]),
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
}) satisfies AccessPolicy<Config>;

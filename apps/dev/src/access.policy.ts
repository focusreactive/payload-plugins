import {
  type AccessPolicy,
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  or,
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
const published = filter(() => ({ _status: { equals: "published" } }));
const ownMember = filter(({ req }) =>
  req.user?.collection === "members" ? { id: { equals: req.user.id } } : false
);
const ownMcpKeys = filter(({ req }) =>
  req.user?.collection === "users" ? { user: { equals: req.user.id } } : false
);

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
    pages: { ...staffContent, read: or(isStaff, published), readVersions: isStaff },
    articles: { ...staffContent, readVersions: isStaff },
    playground: { ...staffContent, readVersions: isStaff },
    members: {
      create: nobody,
      read: ownMember,
      update: ownMember,
      delete: nobody,
      unlock: nobody,
      admin: nobody,
    },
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
    "presets-plugin": { mcp: {} },
    ab: {
      createVariant: isEditor,
      splitTraffic: isAdmin,
      mcp: { createVariant: isEditor, splitTraffic: isAdmin },
    },
    "comments-plugin": {
      view: isEditor,
      comment: isEditor,
      resolve: isEditor,
      moderate: isAdmin,
      mcp: { view: isEditor, comment: isEditor, resolve: isEditor, moderate: isAdmin },
    },
    analytics: {
      viewAnalytics: isEditor,
      viewSessions: isAdmin,
      viewAbResults: isEditor,
      mcp: { viewAnalytics: isEditor, viewSessions: isAdmin, viewAbResults: isEditor },
    },
    seo: {
      viewKeyphrases: isStaff,
      editKeyphrases: isStaff,
      generate: isEditor,
      mcp: { viewKeyphrases: isStaff, editKeyphrases: isStaff, generate: isEditor },
    },
    translator: {
      translate: isStaff,
      translateInBulk: isEditor,
      publish: isEditor,
      manageJobs: isAdmin,
      mcp: {
        translate: isStaff,
        translateInBulk: isEditor,
        publish: isEditor,
        manageJobs: isAdmin,
      },
    },
    workflows: {
      view: isStaff,
      start: isStaff,
      fire: isStaff,
      abort: isEditor,
      mcp: { view: isStaff, start: isStaff, fire: isStaff, abort: isEditor },
    },
    "audit-log": { export: isAdmin, mcp: { export: isAdmin } },
    "scheduled-publish": { mcp: {} },
  },
  allowedEndpoints: [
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

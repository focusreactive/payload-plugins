import {
  type AccessPolicy,
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  type Gate,
  nobody,
  or,
  panelUser,
} from "@focus-reactive/payload-plugin-guard";
import {
  readableWorkflowEvents,
  readableWorkflowRuns,
} from "@focus-reactive/payload-plugin-workflows";
import type {
  documentTranslation,
  TranslatorAccess,
  TranslatorGate,
} from "@focus-reactive/payload-plugin-translator";
import type { Config as PayloadConfig, PayloadRequest } from "payload";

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

// A guarded endpoint takes a panel session alone unless it says otherwise, and these gates read the
// user rather than the strategy. The translator checks callers through its own layer, so without
// this an API key or an MCP agent holding the role would reach what the panel was meant to gate.
const fromThePanel = (holds: Gate): TranslatorGate => {
  return ({ req, channel }) => (channel === "session" ? holds({ req }) : false);
};

export const translatorAccess: TranslatorAccess = { translate: fromThePanel(isStaff) };

export const documentTranslationAccess: Parameters<typeof documentTranslation>[0]["access"] = {
  translateInBulk: fromThePanel(isEditor),
  publish: fromThePanel(isEditor),
  manageJobs: fromThePanel(isAdmin),
};

// The admin kit finds queues and chips by title, so only roles trusted to change them may share a view.
export const savedViewSharing: NonNullable<PayloadConfig["queryPresets"]>["filterConstraints"] = ({
  options,
  req,
}) =>
  rolesOf(req).some((role) => role === "admin" || role === "editor")
    ? options
    : options.filter((option) => typeof option !== "string" && option.value === "onlyMe");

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
    playground: {
      create: isEditor,
      read: isEditor,
      update: isEditor,
      delete: isEditor,
      readVersions: isEditor,
    },
    "blocks-lab": staffContent,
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
    "translator-runs": { create: nobody, read: nobody, update: nobody, delete: nobody },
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
    "payload-query-presets": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    header: { read: isStaff, update: isStaff },
    footer: { read: isStaff, update: isStaff, readVersions: isStaff },
    _abManifest: { read: anyone, update: nobody },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    "presets-plugin": { mcp: "all" },
    ab: {
      createVariant: isEditor,
      splitTraffic: isAdmin,
      mcp: "all",
    },
    "comments-plugin": {
      view: isEditor,
      comment: isEditor,
      resolve: isEditor,
      moderate: isAdmin,
      mcp: "all",
    },
    analytics: {
      viewAnalytics: isEditor,
      viewSessions: isAdmin,
      viewAbResults: isEditor,
      mcp: "all",
    },
    seo: {
      viewKeyphrases: isStaff,
      editKeyphrases: isStaff,
      generate: isEditor,
      mcp: "all",
    },
    workflows: {
      view: isStaff,
      start: isStaff,
      fire: isStaff,
      abort: isEditor,
      mcp: "all",
    },
    "audit-log": { export: isAdmin, mcp: "all" },
    "scheduled-publish": { mcp: "all" },
    "admin-kit": {
      search: isStaff,
      customizeDashboard: isStaff,
      personalizeSidebar: isStaff,
      "openView:team": isAdmin,
    },
  },
  allowedEndpoints: [
    {
      method: "post",
      path: "/translator/enqueue",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/enqueue-list",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/field",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/retry/:collection_slug/:collection_id",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/retry/:collection_slug",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/run/:collection_slug/:collection_id",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/stale/dismiss",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "delete",
      path: "/translator/cancel",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "get",
      path: "/translator/collection/:collection_slug",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "get",
      path: "/translator/document/:collection_slug/:collection_id",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "get",
      path: "/translator/document-state/:collection_slug/:collection_id",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "get",
      path: "/translator/list-state/:collection_slug",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/view-documents/:collection_slug",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "get",
      path: "/translator/stale/:collection_slug/:collection_id",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "get",
      path: "/translator/global/:global_slug/document-state",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "get",
      path: "/translator/global/:global_slug/document",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "get",
      path: "/translator/global/:global_slug/stale",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/global/:global_slug/stale/dismiss",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/global/:global_slug/retry",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/global/:global_slug/run",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/global/:global_slug/field",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "post",
      path: "/translator/global/:global_slug/enqueue",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
    },
    {
      method: "delete",
      path: "/translator/global/:global_slug/cancel",
      reason:
        "The translator keeps its own access layer and is not built on the guard; every one of its routes checks the caller before it acts",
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
}) satisfies AccessPolicy<Config>;

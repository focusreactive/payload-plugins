import {
  type AccessPolicy,
  and,
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  type Gate,
  nobody,
  or,
  siteRender,
} from "@focus-reactive/payload-plugin-guard";
import type {
  documentTranslation,
  TranslatorAccess,
  TranslatorGate,
} from "@focus-reactive/payload-plugin-translator";
import {
  readableWorkflowEvents,
  readableWorkflowRuns,
} from "@focus-reactive/payload-plugin-workflows";
import type { PayloadRequest } from "payload";

import type { Config, User } from "./payload-types";

type Role = User["role"];

const roleOf = (req: PayloadRequest): Role | undefined =>
  req.user?.collection === "users" ? req.user.role : undefined;

const hasRole = (...roles: Role[]) =>
  gate(({ req }) => {
    const role = roleOf(req);
    return role !== undefined && roles.includes(role);
  });

const isAdmin = hasRole("admin");
const isSiteManager = hasRole("admin", "user");
const isPageAuthor = hasRole("admin", "user", "author");
// Every role of the template. A role added to the users collection gets nothing until it is listed here.
const isStaff = hasRole("admin", "user", "author", "editor");

export const canUseContentAgent = isAdmin;

const ownAccount = filter(({ req }) =>
  req.user?.collection === "users" ? { id: { equals: req.user.id } } : false
);
const otherAccounts = filter(({ req }) =>
  req.user?.collection === "users" ? { id: { not_equals: req.user.id } } : false
);
const ownMcpKeys = filter(({ req }) =>
  req.user?.collection === "users" ? { user: { equals: req.user.id } } : false
);

const published = filter(() => ({ _status: { equals: "published" } }));
const siteReadsPublished = or(isStaff, and(siteRender, published));
const siteReads = or(isStaff, siteRender);

const pluginOwned = { create: nobody, read: nobody, update: nobody, delete: nobody } as const;
const adminOnly = { create: isAdmin, read: isAdmin, update: isAdmin, delete: isAdmin } as const;
// Custom HTML runs as script on the site origin, which is also the admin origin.
const scriptOnlyByAdmins = { create: isAdmin, update: isAdmin } as const;

// A guarded endpoint takes a panel session alone unless it says otherwise, and these gates read the
// user rather than the strategy. The translator checks callers through its own layer, so without
// this an API key or an MCP agent holding the role would reach what the panel was meant to gate.
const fromThePanel = (holds: Gate): TranslatorGate => {
  return ({ req, channel }) => (channel === "session" ? holds({ req }) : false);
};

export const translatorAccess: TranslatorAccess = { translate: fromThePanel(isStaff) };

export const documentTranslationAccess: Parameters<typeof documentTranslation>[0]["access"] = {
  translateInBulk: fromThePanel(isSiteManager),
  publish: fromThePanel(isAdmin),
  manageJobs: fromThePanel(isAdmin),
};

const contentAgentEndpoint = (method: string, path: string) => ({
  method,
  path: `/content-agent/${path}`,
  reason: "content agent route; the plugin refuses callers that canUseContentAgent refuses",
});

export const accessPolicy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: or(isAdmin, ownAccount),
      update: or(isAdmin, ownAccount),
      delete: and(isAdmin, otherAccounts),
      unlock: isAdmin,
      admin: isStaff,
      fields: {
        role: { create: isAdmin, update: isAdmin },
        ssoSubject: { create: nobody, read: nobody, update: nobody },
      },
    },
    // File URLs are public and served straight from storage, so the records are too.
    media: { create: isStaff, read: anyone, update: isStaff, delete: isPageAuthor },
    page: {
      create: isPageAuthor,
      read: siteReadsPublished,
      update: isPageAuthor,
      delete: isPageAuthor,
      readVersions: isStaff,
      fields: { "blocks.rawHtml.html": scriptOnlyByAdmins },
    },
    posts: {
      create: isStaff,
      read: siteReadsPublished,
      update: isStaff,
      delete: isStaff,
      readVersions: isStaff,
      fields: { "blocks.rawHtml.html": scriptOnlyByAdmins },
    },
    categories: { create: isStaff, read: siteReads, update: isStaff, delete: isStaff },
    authors: { create: isStaff, read: siteReads, update: isStaff, delete: isStaff },
    testimonials: {
      create: isSiteManager,
      read: siteReads,
      update: isSiteManager,
      delete: isSiteManager,
    },
    header: {
      create: isSiteManager,
      read: siteReadsPublished,
      update: isSiteManager,
      delete: isSiteManager,
      readVersions: isStaff,
    },
    footer: {
      create: isSiteManager,
      read: siteReadsPublished,
      update: isSiteManager,
      delete: isSiteManager,
      readVersions: isStaff,
    },
    globalBlock: {
      create: isPageAuthor,
      read: siteReadsPublished,
      update: isPageAuthor,
      delete: isPageAuthor,
      readVersions: isStaff,
      fields: { "block.rawHtml.html": scriptOnlyByAdmins },
    },
    "document-embeddings": adminOnly,
    redirects: {
      create: isSiteManager,
      read: or(isSiteManager, siteRender),
      update: isSiteManager,
      delete: isSiteManager,
    },
    "seo-keyphrases": pluginOwned,
    presets: {
      create: isPageAuthor,
      read: isStaff,
      update: isPageAuthor,
      delete: isPageAuthor,
      fields: { "presetBlock.rawHtml.html": scriptOnlyByAdmins },
    },
    "page-templates": {
      create: isPageAuthor,
      read: isStaff,
      update: isPageAuthor,
      delete: isPageAuthor,
    },
    comments: pluginOwned,
    "comment-reads": pluginOwned,
    "translator-runs": pluginOwned,
    "ab-experiments": { create: nobody, read: isPageAuthor, update: nobody, delete: nobody },
    "payload-mcp-api-keys": {
      create: isPageAuthor,
      read: ownMcpKeys,
      update: ownMcpKeys,
      delete: ownMcpKeys,
      unlock: ownMcpKeys,
      admin: nobody,
      fields: { user: { create: nobody, update: nobody } },
    },
    "audit-events": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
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
    "payload-folders": {
      create: isPageAuthor,
      read: isStaff,
      update: isPageAuthor,
      delete: isPageAuthor,
    },
    "payload-kv": "payload-default",
    "payload-jobs": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    "site-settings": { read: siteReadsPublished, update: isSiteManager, readVersions: isStaff },
    _abManifest: { read: anyone, update: nobody },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    "presets-plugin": { mcp: "all" },
    "scheduled-publish": { mcp: "all" },
    ab: {
      createVariant: isAdmin,
      splitTraffic: isAdmin,
      mcp: "all",
    },
    analytics: {
      viewAnalytics: isPageAuthor,
      viewSessions: isPageAuthor,
      viewAbResults: isPageAuthor,
      mcp: "all",
    },
    "audit-log": { export: isAdmin, mcp: "all" },
    "comments-plugin": {
      view: isStaff,
      comment: isStaff,
      resolve: isStaff,
      moderate: isAdmin,
      mcp: "all",
    },
    seo: {
      viewKeyphrases: isStaff,
      editKeyphrases: isStaff,
      generate: isStaff,
      mcp: "all",
    },
    "visual-editing": {
      preview: isStaff,
      editInline: isStaff,
      mcp: "all",
    },
    workflows: {
      view: isStaff,
      start: isStaff,
      fire: isStaff,
      abort: isSiteManager,
      mcp: "all",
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
      path: "/mcp",
      reason: "Payload's MCP plugin; it authenticates MCP API keys itself",
    },
    {
      method: "post",
      path: "/mcp",
      reason: "Payload's MCP plugin; it authenticates MCP API keys itself",
    },
    {
      method: "post",
      path: "/vercel-blob-client-upload-route",
      reason:
        "Vercel Blob client uploads; the storage plugin requires a signed-in user with create or update access to the upload collection",
    },
    contentAgentEndpoint("post", "chat"),
    contentAgentEndpoint("get", "conversations"),
    contentAgentEndpoint("get", "messages"),
    contentAgentEndpoint("get", "init"),
    contentAgentEndpoint("post", "init"),
    contentAgentEndpoint("get", "diff"),
    contentAgentEndpoint("post", "publish"),
    contentAgentEndpoint("get", "changes"),
    contentAgentEndpoint("post", "discard"),
  ],
}) satisfies AccessPolicy<Config>;

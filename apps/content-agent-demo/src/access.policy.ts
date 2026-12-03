import {
  type AccessPolicy,
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  or,
} from "@focus-reactive/payload-plugin-guard";
import type { TypedUser } from "payload";

import type { Config, User } from "./payload-types";

type Role = NonNullable<User["roles"]>[number];

const hasRole = (user: TypedUser | null | undefined, ...roles: Role[]) =>
  user?.collection === "users" && (user.roles ?? []).some((role) => roles.includes(role));

const isAdmin = gate(({ req }) => hasRole(req.user, "admin"));
const isStaff = gate(({ req }) => hasRole(req.user, "admin", "editor"));
const ownAccount = filter(({ req }) =>
  req.user?.collection === "users" ? { id: { equals: req.user.id } } : false
);
const published = filter(() => ({ _status: { equals: "published" } }));

// The agent's MCP transport acts with the shared MCP key's grants, whoever is chatting.
export const canUseContentAgent = isAdmin;
export const canPreviewDrafts = isStaff;

const reference = { create: isStaff, read: anyone, update: isStaff, delete: isAdmin } as const;
const content = {
  create: isStaff,
  read: or(isStaff, published),
  update: isStaff,
  delete: isAdmin,
  readVersions: isStaff,
  unlock: isStaff,
} as const;
const contentAgentEndpoint = (method: string, path: string) => ({
  method,
  path: `/content-agent/${path}`,
  reason: "payload-content-agent route; the plugin refuses callers that canUseContentAgent refuses",
});

export const accessPolicy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: or(isAdmin, ownAccount),
      update: or(isAdmin, ownAccount),
      delete: isAdmin,
      readVersions: isAdmin,
      unlock: isAdmin,
      admin: isStaff,
      fields: { roles: { create: isAdmin, update: isAdmin } },
    },
    // The public site renders images, author names and category titles.
    media: reference,
    authors: reference,
    categories: reference,
    posts: content,
    pages: content,
    "payload-mcp-api-keys": {
      create: isAdmin,
      read: isAdmin,
      update: isAdmin,
      delete: isAdmin,
      unlock: isAdmin,
      admin: nobody,
      fields: { user: { create: nobody, update: nobody } },
    },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {
    "site-settings": { read: or(isStaff, published), update: isStaff, readVersions: isStaff },
  },
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {},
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
    contentAgentEndpoint("post", "chat"),
    contentAgentEndpoint("get", "conversations"),
    contentAgentEndpoint("get", "messages"),
    contentAgentEndpoint("get", "init"),
    contentAgentEndpoint("post", "init"),
    contentAgentEndpoint("get", "diff"),
    contentAgentEndpoint("post", "publish"),
    contentAgentEndpoint("get", "changes"),
    contentAgentEndpoint("get", "rating"),
    contentAgentEndpoint("post", "rating"),
  ],
}) satisfies AccessPolicy<Config>;

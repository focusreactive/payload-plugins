import { AsyncLocalStorage } from "node:async_hooks";

import type { PayloadRequest, TypedUser } from "payload";

import { originOf } from "./ownRequest";

export type Channel = "session" | "api-key" | "mcp" | "none";

export type Principal =
  | { kind: "anonymous"; channel: "none" }
  | { kind: "foreign"; channel: Channel; user: TypedUser }
  | { kind: "panel"; channel: Channel; user: TypedUser };

const CHANNEL_OF_STRATEGY: Record<string, Channel> = {
  "api-key": "api-key",
  "mcp-api-key": "mcp",
};

const cache = new WeakMap<object, { user: unknown; principal: Promise<Principal> }>();
// Scoped to the async call chain, not the request: Payload evaluates many access functions of one request at once.
const resolvingAdminAccess = new AsyncLocalStorage<object>();

const resolve = async (req: PayloadRequest): Promise<Principal> => {
  const { user } = req;
  if (!user) {
    return { kind: "anonymous", channel: "none" };
  }
  const strategy = (user as { _strategy?: string })._strategy ?? "";
  const channel = CHANNEL_OF_STRATEGY[strategy] ?? "session";
  if (user.collection !== req.payload.config.admin.user) {
    return { kind: "foreign", channel, user };
  }
  const adminAccess = req.payload.collections[user.collection]?.config.access.admin;
  if (!adminAccess) {
    return { kind: "panel", channel, user };
  }
  const allowed = await resolvingAdminAccess.run(req, () => adminAccess({ req }));
  return { kind: allowed === true ? "panel" : "foreign", channel, user };
};

export const principalOf = async (request: PayloadRequest): Promise<Principal> => {
  const req = originOf(request);
  if (resolvingAdminAccess.getStore() === req) {
    throw new Error(
      "[guard] access.admin of the admin user collection cannot depend on panelUser or principalOf"
    );
  }
  const cached = cache.get(req);
  if (cached && cached.user === req.user) {
    return await cached.principal;
  }
  const principal = resolve(req);
  cache.set(req, { user: req.user, principal });
  return await principal;
};

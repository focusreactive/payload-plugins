import type { Payload, PayloadRequest } from "payload";

// `_strategy` is what Payload puts on the user it authenticated, and an access rule may read it to
// tell a panel session from an API key. A caller without one is nobody Payload signed in.
type Caller = { id: string | number; collection: string; _strategy?: string };

const adminCallers = new WeakMap<Payload, Promise<Caller>>();

async function createAdminCaller(payload: Payload): Promise<Caller> {
  const collection = payload.config.admin.user;
  const user = await payload.create({
    collection: collection as "users",
    data: { email: "translator-caller@test.dev", password: "pw123456" } as never,
  });
  return { id: user.id, collection, _strategy: "local-jwt" };
}

/** A real user of `config.admin.user`, created on first use and shared by every call on that Payload. */
function adminCaller(payload: Payload): Promise<Caller> {
  let caller = adminCallers.get(payload);
  if (!caller) {
    caller = createAdminCaller(payload);
    adminCallers.set(payload, caller);
  }
  return caller;
}

/**
 * Invoke one of the translator plugin's registered HTTP endpoints IN-PROCESS, without an HTTP layer.
 *
 * The plugin registers its routes on `payload.config.endpoints`; the handlers read only `req.payload`,
 * `req.routeParams`, `req.user` and (for POSTs) `await req.json()`, and the test config passes an
 * explicit open guard — so a minimal `PayloadRequest` stub drives the real
 * handler code path. This is the faithful way to trigger a manual translation (`POST /translator/enqueue`)
 * or read staleness (`GET /translator/stale/:collection_slug/:collection_id`) from a local-API test.
 *
 * @param opts.user - the signed-in caller. Omitted, a user of the admin user collection calls;
 *   `null` sends the request with no session.
 * @returns the endpoint's HTTP status, and the parsed JSON body — `undefined` when the response
 * has no body (204).
 */
export async function callEndpoint(
  payload: Payload,
  method: "get" | "post" | "delete",
  path: string,
  opts?: {
    routeParams?: Record<string, unknown>;
    /** The query string a GET route reads, without the leading `?`, e.g. `ids=a,b`. */
    query?: string;
    body?: unknown;
    user?: Caller | null;
    /** The admin's language, which the state reads resolve a per-language field label against. */
    language?: string;
  }
): Promise<{ status: number; data: unknown }> {
  const endpoint = (payload.config.endpoints ?? []).find(
    (e) => e.method === method && e.path === path
  );
  if (!endpoint) {
    throw new Error(`No ${method.toUpperCase()} endpoint registered at "${path}"`);
  }

  const req = {
    payload,
    routeParams: opts?.routeParams ?? {},
    searchParams: new URLSearchParams(opts?.query ?? ""),
    i18n: { language: opts?.language ?? "en" },
    headers: new Headers(opts?.body === undefined ? {} : { "content-type": "application/json" }),
    json: async () => opts?.body,
    user: opts?.user === undefined ? await adminCaller(payload) : opts.user,
  } as unknown as PayloadRequest;

  const res = await endpoint.handler(req);
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : undefined };
}

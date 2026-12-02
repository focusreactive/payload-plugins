import { createLocalReq } from "payload";
import type { Payload } from "payload";

import { harnessUserOf } from "./bootTestPayload";

/**
 * Invoke one of the translator plugin's registered HTTP endpoints IN-PROCESS, without an HTTP layer.
 *
 * The request is one Payload builds itself, carrying a JSON body and the caller as `req.user`, so the
 * guard in front of every route runs exactly as it does over HTTP. The caller defaults to the boot's
 * seeded editor; pass `user: null` to call anonymously.
 *
 * @returns the endpoint's HTTP status, and the parsed JSON body — `undefined` when the response
 * has no body (204).
 */
export async function callEndpoint(
  payload: Payload,
  method: "get" | "post" | "delete",
  path: string,
  opts?: {
    routeParams?: Record<string, unknown>;
    body?: unknown;
    user?: Record<string, unknown> | null;
  }
): Promise<{ status: number; data: unknown }> {
  const endpoint = (payload.config.endpoints ?? []).find(
    (e) => e.method === method && e.path === path
  );
  if (!endpoint) {
    throw new Error(`No ${method.toUpperCase()} endpoint registered at "${path}"`);
  }

  const user = opts?.user === undefined ? harnessUserOf(payload) : opts.user;
  const req = await createLocalReq({ user: (user ?? undefined) as never }, payload);
  Object.assign(req, {
    method: method.toUpperCase(),
    headers: new Headers({ "content-type": "application/json" }),
    body: method === "get" ? undefined : Response.json(opts?.body ?? {}).body,
    routeParams: opts?.routeParams ?? {},
    query: {},
  });

  const res = await endpoint.handler(req);
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : undefined };
}

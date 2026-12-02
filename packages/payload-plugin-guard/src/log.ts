import { APIError, type PayloadRequest } from "payload";

import { type Principal, principalOf } from "./principal";

export interface Refusal {
  plugin: string;
  status: number;
  kind?: string;
  endpoint?: string;
  capability?: string;
  hook?: string;
}

const REFUSAL_STATUSES: ReadonlySet<number> = new Set([401, 403]);

export const isRefusal = (error: unknown): error is APIError =>
  error instanceof APIError && REFUSAL_STATUSES.has(error.status);

const describe = (principal: Principal | undefined) =>
  principal?.kind === "panel" || principal?.kind === "foreign"
    ? {
        kind: principal.kind,
        channel: principal.channel,
        user: { collection: principal.user.collection, id: principal.user.id },
      }
    : principal;

export const logRefusal = async (req: PayloadRequest, refusal: Refusal) => {
  const principal = await principalOf(req).catch(() => undefined);
  req.payload.logger.warn(
    { guard: { ...refusal, principal: describe(principal) } },
    `[guard] ${refusal.plugin} refused a request with ${refusal.status}`
  );
};

import { type Caller, caller } from "@focus-reactive/payload-plugin-guard";
import type { Payload, PayloadRequest, TypedUser } from "payload";
import { createLocalReq } from "payload";

import type { RequestScope } from "./RequestScope.shapes.js";
import { freshReq } from "./RequestScope.shapes.js";

/** A fresh request per operation: the Local API writes the locale onto the request it is given. */
export type Acting = {
  readonly user: TypedUser;
  req(locale?: string): Promise<PayloadRequest>;
  caller(locale?: string): Promise<Caller>;
};

export function localRequest(
  payload: Payload,
  options: { scope?: RequestScope; user?: TypedUser; locale?: string } = {}
): Promise<PayloadRequest> {
  return createLocalReq(
    {
      req: freshReq(options.scope ?? {}) as Partial<PayloadRequest>,
      user: options.user,
      locale: options.locale,
    },
    payload
  );
}

export function actingAs(payload: Payload, user: TypedUser, scope: RequestScope = {}): Acting {
  const req = (locale?: string) => localRequest(payload, { scope, user, locale });
  return {
    user,
    req,
    caller: async (locale) => caller(await req(locale)),
  };
}

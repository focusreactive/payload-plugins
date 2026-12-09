import type { Payload, PayloadRequest, TypedUser } from "payload";

import type {
  TranslatorAccess,
  TranslatorCapability,
} from "../../../types/TranslatorAccess.types.js";

import { holdsCapability } from "./holdsCapability.js";

/**
 * An admin control renders where no request exists, and a gate is written against one. What a gate
 * needs to answer "may this person translate" is the caller and the instance to ask about them;
 * `createLocalReq` would build the rest — locale resolution, i18n, a transaction — on every page
 * render, to decide whether to draw a button.
 *
 * The cost is an asymmetry worth knowing: a gate that reads past the user, the headers and the
 * instance sees less here than at a route, where the request is Payload's own.
 */
export async function askFromThePanel(
  access: TranslatorAccess,
  capability: TranslatorCapability,
  panel: { payload: Payload; user: TypedUser | undefined; headers: Headers }
): Promise<boolean> {
  const asIfRequested = {
    user: panel.user ?? null,
    headers: panel.headers,
    payload: panel.payload,
  } as PayloadRequest;
  return await holdsCapability(access, asIfRequested, capability);
}

import type { PayloadRequest } from "payload";

import type {
  TranslatorAccess,
  TranslatorCapability,
} from "../../../types/TranslatorAccess.types.js";

import { channelOf } from "./channelOf.js";

function isNavigationSignal(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error;
}

export async function holdsCapability(
  access: TranslatorAccess,
  req: PayloadRequest,
  capability: TranslatorCapability
): Promise<boolean> {
  try {
    const gate = access[capability];
    return (await gate({ req, channel: channelOf(req.user?._strategy) })) === true;
  } catch (error) {
    if (isNavigationSignal(error)) throw error;
    console.error("[TranslateKit] Access gate threw; refusing the request:", error);
    return false;
  }
}

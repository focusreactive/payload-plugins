import type { PayloadRequest } from "payload";

import type { TranslatorAction } from "../../../types/TranslatorAction.js";
import type { TranslatorAccess } from "../../../types/TranslatorAccess.types.js";

import { capabilityOf } from "./capabilities.js";
import { channelOf } from "./channelOf.js";

function isNavigationSignal(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error;
}

export async function askTheGuard(
  access: TranslatorAccess,
  req: PayloadRequest,
  action: TranslatorAction
): Promise<boolean> {
  try {
    const gate = access[capabilityOf(action)];
    return (await gate({ req, channel: channelOf(req.user?._strategy) })) === true;
  } catch (error) {
    if (isNavigationSignal(error)) throw error;
    console.error("[TranslateKit] Access gate threw; refusing the request:", error);
    return false;
  }
}

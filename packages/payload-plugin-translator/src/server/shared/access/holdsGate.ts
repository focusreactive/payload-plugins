import type { PayloadRequest } from "payload";

import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";

import { channelOf } from "./channelOf.js";

export function isNavigationSignal(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error;
}

export async function holdsGate(gate: TranslatorGate, req: PayloadRequest): Promise<boolean> {
  try {
    return (await gate({ req, channel: channelOf(req.user?._strategy) })) === true;
  } catch (error) {
    if (isNavigationSignal(error)) throw error;
    console.error("[TranslateKit] Access gate threw; refusing the request:", error);
    return false;
  }
}

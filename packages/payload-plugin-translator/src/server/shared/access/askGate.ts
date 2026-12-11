import type { PayloadRequest } from "payload";

import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";

import type { GateVerdict } from "./AskGate.types.js";
import { channelOf } from "./channelOf.js";

export function isNavigationSignal(error: unknown): boolean {
  return typeof error === "object" && error !== null && "digest" in error;
}

export async function askGate(gate: TranslatorGate, req: PayloadRequest): Promise<GateVerdict> {
  try {
    const answer = await gate({ req, channel: channelOf(req.user?._strategy) });
    return answer === true ? { kind: "granted" } : { kind: "refused" };
  } catch (cause) {
    return isNavigationSignal(cause)
      ? { kind: "navigationSignal", cause }
      : { kind: "threw", cause };
  }
}

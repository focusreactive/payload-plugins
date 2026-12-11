import type { PayloadRequest } from "payload";

import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";

import { askGate } from "./askGate.js";

export async function holdsGate(gate: TranslatorGate, req: PayloadRequest): Promise<boolean> {
  const verdict = await askGate(gate, req);
  if (verdict.kind === "navigationSignal") throw verdict.cause;
  if (verdict.kind === "threw") {
    console.error("[TranslateKit] Access gate threw; refusing the request:", verdict.cause);
  }
  return verdict.kind === "granted";
}

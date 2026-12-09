import type { PayloadRequest } from "payload";

import type {
  TranslatorAccess,
  TranslatorCapability,
} from "../../../types/TranslatorAccess.types.js";

import { holdsGate } from "./holdsGate.js";

export async function holdsCapability(
  access: TranslatorAccess,
  req: PayloadRequest,
  capability: TranslatorCapability
): Promise<boolean> {
  return await holdsGate(access[capability], req);
}

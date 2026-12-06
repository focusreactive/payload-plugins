import type { PayloadRequest } from "payload";

import type { TranslatorAction } from "../../../types/TranslatorAction.js";
import type { TranslatorAccess } from "../../../types/TranslatorAccess.types.js";

import { capabilityOf } from "./capabilities.js";
import { holdsCapability } from "./holdsCapability.js";

export async function askTheGuard(
  access: TranslatorAccess,
  req: PayloadRequest,
  action: TranslatorAction
): Promise<boolean> {
  return await holdsCapability(access, req, capabilityOf(action));
}

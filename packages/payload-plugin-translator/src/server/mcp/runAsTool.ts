import { GuardError, principalOf } from "@focus-reactive/payload-plugin-guard";
import type { Caller, PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

import type { TranslatorGuard } from "../shared/index.js";

type Handle = (args: PanelHandlerArgs<never>) => Promise<{ data?: unknown } | undefined>;

type ToolArgs = { input: unknown; caller: Caller; req: PayloadRequest };

export const runAsTool = async (guard: TranslatorGuard, handle: Handle, args: ToolArgs) => {
  const { input, caller, req } = args;
  const principal = await principalOf(req);
  if (principal.kind !== "panel") throw new GuardError(403, "Forbidden");
  const result = await handle({
    input: input as never,
    params: input as Record<string, string | undefined>,
    query: {},
    req,
    caller,
    principal,
    system: (reason) => guard.system(req, reason),
  });
  return result?.data ?? { success: true };
};

import { GuardError, type PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest, TypedUser } from "payload";

import type { TranslatorGuard } from "../../../shared/index.js";

export const EDITOR = { id: 1, collection: "users" } as unknown as TypedUser;

export const guardManaging = (...managed: string[]): TranslatorGuard =>
  ({
    hook: (fn: (args: unknown) => unknown) => fn,
    collection: (definition: unknown) => definition,
    slug: (input: unknown) => {
      if (typeof input === "string" && managed.includes(input)) return input;
      throw new GuardError(400, "Unknown collection");
    },
  }) as unknown as TranslatorGuard;

export const panelArgs = <I>(
  overrides: Partial<Omit<PanelHandlerArgs<I>, "req">> & { req?: Partial<PayloadRequest> }
): PanelHandlerArgs<I> =>
  ({
    input: undefined,
    params: {},
    query: {},
    caller: { can: async () => true },
    system: () => {
      throw new Error("system() is not expected here");
    },
    principal: { kind: "panel", channel: "session", user: EDITOR },
    ...overrides,
    req: { payload: {}, ...overrides.req },
  }) as unknown as PanelHandlerArgs<I>;

/** What the endpoint would answer: the guard turns a `GuardError` into its status and message. */
export async function respond(run: () => Promise<unknown>): Promise<{ status: number; body: any }> {
  try {
    const result = await run();
    return result === undefined ? { status: 204, body: null } : { status: 200, body: result };
  } catch (error) {
    if (error instanceof GuardError) {
      return { status: error.status, body: { error: error.publicMessage } };
    }
    throw error;
  }
}

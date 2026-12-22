import type { PayloadRequest } from "payload";
import { isRecord } from "../../borders.js";
import type { DocId } from "../../borders.js";
import type { AccessEntity, AccessOperation } from "./entities.js";

/** "some": the rule limits the operation to some documents, or needs the document to decide. */
export type Verdict = "all" | "some" | "none";

export type Verdicts = Record<AccessOperation, Verdict>;

export async function runRule(
  { config }: AccessEntity,
  operation: AccessOperation,
  args: { req: PayloadRequest; id?: DocId; data?: unknown }
): Promise<unknown> {
  const rule: unknown = (config.access as Record<string, unknown> | undefined)?.[operation];

  return typeof rule === "function"
    ? (rule as (input: typeof args) => unknown)(args)
    : // Payload has the same default: a person who is logged in.
      !!args.req.user;
}

async function verdictOf(
  entity: AccessEntity,
  operation: AccessOperation,
  req: PayloadRequest
): Promise<Verdict> {
  if (operation === "create" && entity.target.global) return "none";

  try {
    const result = await runRule(entity, operation, { req });

    if (!result) return "none";

    return isRecord(result) && operation !== "create" ? "some" : "all";
  } catch {
    // The rule needs the document or the data. Each call is checked with them.
    return "some";
  }
}

export async function verdictsOf(entity: AccessEntity, req: PayloadRequest): Promise<Verdicts> {
  const [read, create, update] = await Promise.all([
    verdictOf(entity, "read", req),
    verdictOf(entity, "create", req),
    verdictOf(entity, "update", req),
  ]);

  return { read, create, update };
}

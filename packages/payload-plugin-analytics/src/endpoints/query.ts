import { APIError, type PayloadRequest } from "payload";
import { type Caller, type Guard, GuardError } from "@focus-reactive/payload-plugin-guard";
import type { z } from "zod";
import { throttle } from "../services/throttle";
import type { AnalyticsCapability } from "../types/config";
import { userKeyOf } from "../utils/access/userKey";
import { mapGa4Error } from "./errorMapping";
import { formatZodIssues } from "./validateBody";

export interface QueryArgs<I> {
  input: I;
  req: PayloadRequest;
  caller: Caller;
  params: Record<string, string | undefined>;
}

export interface QueryEndpoint<I> {
  path: string;
  capability: AnalyticsCapability;
  schema: z.ZodType<I>;
  run: (args: QueryArgs<I>) => Promise<unknown>;
}

const MAX_ERROR_LENGTH = 500;

const parse =
  <I>(schema: z.ZodType<I>) =>
  (raw: unknown): I => {
    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      throw new GuardError(400, formatZodIssues(parsed.error.issues).slice(0, MAX_ERROR_LENGTH));
    }
    return parsed.data;
  };

const failure = (req: PayloadRequest, error: unknown): Response => {
  if (error instanceof APIError) throw error;
  const mapped = mapGa4Error(error);
  req.payload.logger.error({ err: error, msg: `[analytics] ${req.pathname} failed` });
  return Response.json({ error: mapped.publicMessage }, { status: mapped.status });
};

export function registerQuery<I>(guard: Guard<AnalyticsCapability>, endpoint: QueryEndpoint<I>) {
  guard.endpoint<"post", I, Response>({
    kind: "panel",
    capability: endpoint.capability,
    method: "post",
    path: endpoint.path,
    input: parse(endpoint.schema),
    handler: async ({ input, req, caller, params }) => {
      throttle(userKeyOf(req));
      try {
        return Response.json(await endpoint.run({ input, req, caller, params }));
      } catch (error) {
        return failure(req, error);
      }
    },
  });
}

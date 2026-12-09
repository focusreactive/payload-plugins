import { APIError, type PayloadRequest } from "payload";
import {
  type Caller,
  fenceUntrustedDeep,
  type Guard,
  GuardError,
} from "@focus-reactive/payload-plugin-guard";
import type { z } from "zod";
import { UNTRUSTED_NOTICE } from "../mcp/skill";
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

export interface QueryTool {
  name: string;
  description: string;
  parameters: z.ZodRawShape;
}

export interface QueryEndpoint<I> {
  path: string;
  capability: AnalyticsCapability;
  schema: z.ZodType<I>;
  run: (args: QueryArgs<I>) => Promise<unknown>;
  tool?: QueryTool;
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

const FENCED = /^<untrusted>([\s\S]*)<\/untrusted>$/u;

const unfenced = (raw: unknown) =>
  raw && typeof raw === "object"
    ? Object.fromEntries(
        Object.entries(raw).map(([key, value]) => [
          key,
          typeof value === "string" ? (FENCED.exec(value)?.[1] ?? value) : value,
        ])
      )
    : raw;

const failure = (req: PayloadRequest, error: unknown): Response => {
  if (error instanceof APIError) throw error;
  const mapped = mapGa4Error(error);
  req.payload.logger.error({ err: error, msg: `[analytics] ${req.pathname} failed` });
  return Response.json({ error: mapped.publicMessage }, { status: mapped.status });
};

const toolFailure = (req: PayloadRequest, error: unknown): never => {
  if (error instanceof APIError) throw error;
  const mapped = mapGa4Error(error);
  req.payload.logger.error({ err: error, msg: `[analytics] the MCP tool failed` });
  throw new GuardError(mapped.status, mapped.publicMessage);
};

export function registerQueryTool<I>(
  guard: Guard<AnalyticsCapability>,
  endpoint: Pick<QueryEndpoint<I>, "capability" | "schema" | "run"> & { tool: QueryTool }
) {
  guard.tool<I>({
    ...endpoint.tool,
    capability: endpoint.capability,
    input: (raw) => parse(endpoint.schema)(unfenced(raw)),
    handler: async ({ input, req, caller }) => {
      throttle(userKeyOf(req));
      try {
        return {
          untrustedText: UNTRUSTED_NOTICE,
          result: fenceUntrustedDeep(await endpoint.run({ input, req, caller, params: {} })),
        };
      } catch (error) {
        return toolFailure(req, error);
      }
    },
  });
}

export function registerQuery<I>(guard: Guard<AnalyticsCapability>, endpoint: QueryEndpoint<I>) {
  if (endpoint.tool) {
    registerQueryTool(guard, { ...endpoint, tool: endpoint.tool });
  }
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

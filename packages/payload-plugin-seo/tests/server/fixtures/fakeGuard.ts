import { caller, GuardError, system } from "@focus-reactive/payload-plugin-guard";
import { APIError, type PayloadRequest } from "payload";
import { KEYPHRASES_COLLECTION_SLUG } from "../../../src/constants";
import type { SeoGuard } from "../../../src/server/keyphrases/types";

interface Definition {
  method: string;
  path: string;
  input?: (raw: unknown) => unknown;
  handler: (args: object) => unknown;
}

interface FakeRequest {
  user?: unknown;
  query?: Record<string, unknown>;
  json?: () => Promise<unknown>;
  payload: unknown;
}

export function fakeGuard(managed: string[]) {
  const definitions: Definition[] = [];
  const tools: { name: string; capability: string }[] = [];
  const slugs = [...managed, KEYPHRASES_COLLECTION_SLUG];
  const bind = (req: PayloadRequest) => ({
    caller: caller(req),
    system: (reason: string) => system(req, reason, slugs),
  });

  const guard = {
    endpoint: (definition: Definition) => definitions.push(definition),
    tool: (definition: { name: string; capability: string }) => tools.push(definition),
    slug: (input: unknown) => {
      if (typeof input === "string" && managed.includes(input)) return input;
      throw new GuardError(400, "Unknown collection");
    },
    hook: (fn: (args: object) => unknown) => (args: { req: PayloadRequest }) =>
      fn({ ...args, ...bind(args.req) }),
    collection: ({ locked: _locked, ...rest }: Record<string, unknown>) => rest,
  } as unknown as SeoGuard;

  const request = async (method: string, path: string, fake: FakeRequest): Promise<Response> => {
    const definition = definitions.find((d) => d.method === method && d.path === path);
    if (!definition) throw new Error(`no ${method} ${path}`);

    const req = { query: {}, ...fake } as unknown as PayloadRequest;
    try {
      const raw = method === "get" ? req.query : await fake.json?.();
      const input = definition.input?.(raw);
      const result = await definition.handler({
        input,
        req,
        query: req.query,
        params: {},
        principal: { kind: "panel", channel: "session", user: req.user },
        ...bind(req),
      });

      return result instanceof Response ? result : Response.json(result);
    } catch (error) {
      if (error instanceof APIError) {
        return Response.json({ error: error.message }, { status: error.status });
      }
      throw error;
    }
  };

  return { guard, definitions, tools, request };
}

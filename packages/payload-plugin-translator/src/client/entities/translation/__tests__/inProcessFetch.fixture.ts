import type { Endpoint, PayloadRequest } from "payload";

import { resolveSettings } from "../../../../settings.js";
import { createStubRoutes } from "./stub-world/http/index.js";
import type { StubAccess } from "./stub-world/http/createStubRoutes.js";
import { StubWorld } from "./stub-world/model/index.js";
import { SCENARIOS } from "./stub-world/scenarios/index.js";
import type { ApiBase } from "../../../shared/api/createRequest.js";
import type { DocumentAddress } from "../model/DocumentAddress.types.js";
import type { ContractLocales } from "./TranslationRepository.contract.js";

const API_ROUTE = "/api";

export type InProcessServer = {
  documents: readonly DocumentAddress[];
  locales: ContractLocales;
  access: StubAccess;
};

export type InProcessFetch = {
  fetch: typeof globalThis.fetch;
  baseURL: ApiBase;
  world: StubWorld;
};

const keyOf = ({ collection, id }: { collection: string; id: string }): string =>
  `${collection}:${id}`;

const collectionsOf = (documents: readonly DocumentAddress[]) => {
  return documents.flatMap((document) => (document.kind === "collection" ? [document] : []));
};

const SCENARIO = SCENARIOS.empty;

function stubRoutes(
  world: StubWorld,
  managed: { collections: readonly string[]; globals: readonly string[] },
  access: StubAccess
): Endpoint[] {
  return createStubRoutes({
    world,
    managed: new Set(managed.collections),
    managedGlobals: new Set(managed.globals),
    access,
    basePath: resolveSettings({}).basePath,
    latencyMs: SCENARIO.latencyMs,
    servesCancelAndRunNow: SCENARIO.servesCancelAndRunNow,
  });
}

function match(pattern: string, path: string): Record<string, string> | null {
  const expected = pattern.split("/");
  const actual = path.split("/");
  if (expected.length !== actual.length) return null;
  const params: Record<string, string> = {};
  for (const [index, segment] of expected.entries()) {
    const value = actual[index] ?? "";
    if (segment.startsWith(":")) params[segment.slice(1)] = decodeURIComponent(value);
    else if (segment !== value) return null;
  }
  return params;
}

const textOf = (body: RequestInit["body"]): string => (typeof body === "string" ? body : "");

export function inProcessFetch({ documents, locales, access }: InProcessServer): InProcessFetch {
  const held = new Set(collectionsOf(documents).map(keyOf));
  const world = new StubWorld(SCENARIO);
  const routes = stubRoutes(
    world,
    {
      collections: [...new Set(collectionsOf(documents).map(({ collection }) => collection))],
      globals: documents.flatMap((document) =>
        document.kind === "global" ? [document.global] : []
      ),
    },
    access
  );
  const payload = {
    collections: {},
    config: {
      localization: {
        defaultLocale: locales.source,
        locales: [locales.source, ...locales.targets],
      },
    },
    findByID: async ({ collection, id }: { collection: string; id: string }) =>
      held.has(keyOf({ collection, id })) ? { id, title: "Hello" } : null,
  };

  const fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = new URL(input instanceof Request ? input.url : input, "http://in-process");
    const path = url.pathname.slice(API_ROUTE.length);
    const method = (init.method ?? "GET").toLowerCase();
    for (const endpoint of routes) {
      const params = endpoint.method === method ? match(endpoint.path, path) : null;
      if (!params) continue;
      const body = textOf(init.body);
      const req = {
        routeParams: params,
        searchParams: url.searchParams,
        query: Object.fromEntries(url.searchParams),
        json: async () => (body === "" ? undefined : JSON.parse(body)),
        headers: new Headers(init.headers),
        user: { id: 1 },
        payload,
      } as unknown as PayloadRequest;
      return endpoint.handler(req);
    }
    return Response.json({ message: `No route for ${method} ${path}` }, { status: 404 });
  };

  return { fetch, baseURL: `${API_ROUTE}${resolveSettings({}).basePath}`, world };
}

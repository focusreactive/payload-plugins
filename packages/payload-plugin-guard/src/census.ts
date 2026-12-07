import type { Endpoint, Payload, SanitizedConfig } from "payload";

import { type AppliedPolicy, registry } from "./registry";

export interface CensusEndpoint {
  scope: "root" | "collection" | "global";
  owner?: string;
  method: string;
  path: string;
  origin: "core" | "guard" | "unregistered";
}

export interface CensusReport {
  endpoints: CensusEndpoint[];
  graphQL: { queries: string[]; mutations: string[] };
  jobs: { tasks: string[]; workflows: string[] };
  adminViews: string[];
}

type GraphQLExtension = (graphQL: unknown, context: unknown) => Record<string, unknown> | undefined;

const extensionNames = (
  config: SanitizedConfig,
  graphQL: unknown,
  extension: GraphQLExtension | undefined
) => {
  if (typeof extension !== "function") {
    return [];
  }
  if (!graphQL) {
    return ["(not enumerated: the graphql module could not be loaded)"];
  }
  try {
    const context = {
      collections: {},
      config,
      globals: { config: config.globals },
      Mutation: { name: "Mutation", fields: {} },
      Query: { name: "Query", fields: {} },
      types: { arrayTypes: {}, blockInputTypes: {}, blockTypes: {}, groupTypes: {}, tabTypes: {} },
    };
    return Object.keys(extension(graphQL, context) ?? {});
  } catch (error) {
    return [`(not enumerated: ${error instanceof Error ? error.message : String(error)})`];
  }
};

const viewNames = (prefix: string, views: unknown) =>
  Object.keys((views ?? {}) as Record<string, unknown>).map((name) => `${prefix}${name}`);

interface ConfigEndpoint {
  scope: CensusEndpoint["scope"];
  owner?: string;
  method: string;
  path: string;
  handler: unknown;
  key: string;
}

export const endpointsOf = (config: SanitizedConfig): ConfigEndpoint[] => {
  const describe =
    (scope: CensusEndpoint["scope"], owner?: string) =>
    (endpoint: Endpoint): ConfigEndpoint => {
      const method = endpoint.method.toUpperCase();
      return {
        scope,
        ...(owner ? { owner } : {}),
        method,
        path: endpoint.path,
        handler: endpoint.handler,
        key: `${scope} ${method} ${endpoint.path}`,
      };
    };
  return [
    ...(config.endpoints ?? []).map(describe("root")),
    ...config.collections.flatMap((collection) =>
      (collection.endpoints || []).map(describe("collection", collection.slug))
    ),
    ...config.globals.flatMap((global) =>
      (global.endpoints || []).map(describe("global", global.slug))
    ),
  ];
};

export const censusOf = (config: SanitizedConfig): CensusReport => {
  const applied = registry.applied.get(config);
  if (!applied) {
    throw new Error("[guard] census() needs a config that was passed through withAccessPolicy()");
  }
  const origin = (handler: unknown, key: string): CensusEndpoint["origin"] => {
    if (applied.coreHandlers.has(handler) || applied.coreSources.get(key) === String(handler)) {
      return "core";
    }
    return typeof handler === "function" && registry.handlers.has(handler)
      ? "guard"
      : "unregistered";
  };
  const graphQL = config.graphQL as {
    queries?: GraphQLExtension;
    mutations?: GraphQLExtension;
  };
  return {
    endpoints: endpointsOf(config).map(({ handler, key, ...endpoint }) => ({
      ...endpoint,
      origin: origin(handler, key),
    })),
    graphQL: {
      queries: extensionNames(config, applied.graphQL, graphQL.queries),
      mutations: extensionNames(config, applied.graphQL, graphQL.mutations),
    },
    jobs: {
      tasks: (config.jobs?.tasks ?? []).map((task) => task.slug),
      workflows: (config.jobs?.workflows ?? []).map((workflow) => workflow.slug),
    },
    adminViews: [
      ...viewNames("", config.admin?.components?.views),
      ...config.collections.flatMap((collection) =>
        viewNames(`collections.${collection.slug}.`, collection.admin?.components?.views)
      ),
      ...config.globals.flatMap((global) =>
        viewNames(`globals.${global.slug}.`, global.admin?.components?.views)
      ),
    ],
  };
};

export const census = (payload: Payload): CensusReport => censusOf(payload.config);

const isOgRoute = (endpoint: Endpoint) => endpoint.method === "get" && endpoint.path === "/og";

const isNextOgRoute = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  Object.keys(value).sort().join(",") === "handler,method,path" &&
  isOgRoute(value as Endpoint) &&
  typeof (value as Endpoint).handler === "function";

const refuse = () => {
  throw new TypeError(
    "[guard] endpoints cannot change after the endpoint census; add them in the config or in onInit"
  );
};

const isAppend = (target: Endpoint[], key: string | symbol) =>
  typeof key === "string" && /^\d+$/u.test(key) && Number(key) >= target.length;

// The Next.js REST route of Payload pushes `GET /og` on the first API request unless one exists; its handler cannot be imported here, so it is recognised by when it arrives: after the policy was applied and outside onInit.
export const lockEndpoints = (config: SanitizedConfig, applied: AppliedPolicy) => {
  const target = config.endpoints;
  const ogExpected = !target.some(isOgRoute);
  let phase: "checked" | "init" | "frozen" = "checked";
  config.endpoints = new Proxy(target, {
    set: (array, key, value) => {
      if (isAppend(array, key)) {
        if (ogExpected && phase !== "init" && isNextOgRoute(value) && !array.some(isOgRoute)) {
          applied.coreHandlers.add((value as Endpoint).handler);
          return Reflect.set(array, key, value);
        }
      } else if (key === "length" && value === array.length) {
        return true;
      }
      return phase === "init" ? Reflect.set(array, key, value) : refuse();
    },
    defineProperty: (array, key, descriptor) =>
      phase === "init" ? Reflect.defineProperty(array, key, descriptor) : refuse(),
    deleteProperty: (array, key) =>
      phase === "init" ? Reflect.deleteProperty(array, key) : refuse(),
  });
  for (const entity of [...config.collections, ...config.globals]) {
    if (entity.endpoints) {
      Object.freeze(entity.endpoints);
    }
  }
  return {
    open: () => {
      if (phase === "checked") {
        phase = "init";
      }
    },
    freeze: () => {
      phase = "frozen";
    },
  };
};

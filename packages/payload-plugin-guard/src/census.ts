import type { Endpoint, Payload, SanitizedConfig } from "payload";

import { registry } from "./registry";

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

export const census = (payload: Payload): CensusReport => {
  const { config } = payload;
  const applied = registry.applied.get(config);
  if (!applied) {
    throw new Error("[guard] census() needs a config that was passed through withAccessPolicy()");
  }
  const origin = (handler: unknown): CensusEndpoint["origin"] => {
    if (applied.coreHandlers.has(handler)) {
      return "core";
    }
    return typeof handler === "function" && registry.handlers.has(handler)
      ? "guard"
      : "unregistered";
  };
  const describe =
    (scope: CensusEndpoint["scope"], owner?: string) =>
    (endpoint: Endpoint): CensusEndpoint => ({
      scope,
      ...(owner ? { owner } : {}),
      method: endpoint.method.toUpperCase(),
      path: endpoint.path,
      origin: origin(endpoint.handler),
    });
  const graphQL = config.graphQL as {
    queries?: GraphQLExtension;
    mutations?: GraphQLExtension;
  };
  return {
    endpoints: [
      ...(config.endpoints ?? []).map(describe("root")),
      ...config.collections.flatMap((collection) =>
        (collection.endpoints || []).map(describe("collection", collection.slug))
      ),
      ...config.globals.flatMap((global) =>
        (global.endpoints || []).map(describe("global", global.slug))
      ),
    ],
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

export const freezeEndpoints = (config: SanitizedConfig) => {
  Object.freeze(config.endpoints);
  for (const entity of [...config.collections, ...config.globals]) {
    if (entity.endpoints) {
      Object.freeze(entity.endpoints);
    }
  }
};

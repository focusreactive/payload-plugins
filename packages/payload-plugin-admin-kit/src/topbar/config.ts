import type { Config, SanitizedConfig } from "payload";

import { RSC, SEARCH_LIMIT } from "../constants.js";
import { searchEndpoint } from "../search/endpoint.js";
import { settingsEndpoint } from "../settings/endpoint.js";
import { withDependencies } from "../sidebar/dependencies.js";
import type { AdminKitOptions } from "../types.js";

const SEARCH_ACTION = `${RSC}#SearchAction`;
const THEME_ACTION = `${RSC}#ThemeAction`;
const SETTINGS_ACTION = `${RSC}#SettingsAction`;
const CREATE_ACTION = `${RSC}#CreateAction`;

const actionPath = (action: unknown): unknown =>
  typeof action === "object" && action !== null && "path" in action ? action.path : action;

export const applyTopBar = (config: Config, options: AdminKitOptions): Config => {
  const wanted = [
    ...(options.search ? [SEARCH_ACTION] : []),
    ...(options.sidebar || options.search || options.create ? [THEME_ACTION] : []),
    ...(options.settings || options.dashboard ? [SETTINGS_ACTION] : []),
    ...(options.create ? [CREATE_ACTION] : []),
  ];
  if (wanted.length === 0) {
    return config;
  }
  const actions = config.admin?.components?.actions ?? [];
  const present = new Set(actions.map(actionPath));
  const endpoints = config.endpoints ?? [];
  const added = [
    ...(options.search ? [searchEndpoint(options)] : []),
    ...(options.dashboard ? [settingsEndpoint(options)] : []),
  ].filter(
    (endpoint) =>
      !endpoints.some(
        (existing) => existing.path === endpoint.path && existing.method === endpoint.method
      )
  );
  return withDependencies(
    {
      ...config,
      admin: {
        ...config.admin,
        components: {
          ...config.admin?.components,
          actions: [...actions, ...wanted.filter((action) => !present.has(action))],
        },
      },
      endpoints: added.length > 0 ? [...endpoints, ...added] : config.endpoints,
    },
    (options.settings?.entries ?? []).map((entry) => entry.icon)
  );
};

type Collections = Pick<SanitizedConfig, "collections">;

const topLevelNames = (collection: Collections["collections"][number]): Set<string> =>
  new Set(collection.flattenedFields.map((field) => field.name));

export const searchWarnings = (config: Collections, options: AdminKitOptions): string[] =>
  (options.search?.sources ?? []).flatMap((source) => {
    const collection = config.collections.find(({ slug }) => slug === source.collection);
    if (!collection) {
      return [
        `admin-kit: search source "${source.collection}" names no collection, so it is skipped. Fix the slug in search.sources.`,
      ];
    }
    const names = topLevelNames(collection);
    const paths = [source.title, source.subtitle, source.image, ...source.fields].filter(
      (path): path is string => path !== undefined && path !== ""
    );
    const unknown = [...new Set(paths)].filter(
      (path) => !names.has(path.split(".")[0] ?? path) && path !== "id"
    );
    return [
      ...unknown.map(
        (path) =>
          `admin-kit: search source "${source.collection}" reads "${path}", which "${source.collection}" has no field for. Fix the field in search.sources.`
      ),
      ...(source.limit !== undefined && source.limit > SEARCH_LIMIT
        ? [
            `admin-kit: search source "${source.collection}" asks for limit ${source.limit}; search returns at most ${SEARCH_LIMIT} per source.`,
          ]
        : []),
    ];
  });

export const createWarnings = (config: Collections, options: AdminKitOptions): string[] =>
  (options.create?.collections ?? [])
    .map((entry) => (typeof entry === "string" ? entry : entry.collection))
    .filter((slug) => !config.collections.some((collection) => collection.slug === slug))
    .map(
      (slug) =>
        `admin-kit: create lists "${slug}", which names no collection, so the Create menu leaves it out. Fix the slug in create.collections.`
    );

/**
 * Every route the admin talks to, relative to the plugin's `basePath`. The one spelling of each
 * path: the client, the real routes and the client tests all read it from here, so a path exists
 * in this file and nowhere else.
 *
 * It is not the whole HTTP surface. Three more routes are registered that the admin does not call
 * — the two run-status reads and the staleness read, which the state reads replaced — and they
 * stay out of this table because its keys are what the client's repository selects a route by.
 * The complete registered set is pinned by `server/shared/access/__tests__/everyRegisteredRouteIsGuarded.test.ts`,
 * which boots the plugin and lists every path.
 */
export const ENDPOINTS = {
  documentState: { method: "get", path: "/document-state/:collection_slug/:collection_id" },
  listState: { method: "get", path: "/list-state/:collection_slug" },
  enqueue: { method: "post", path: "/enqueue" },
  enqueueList: { method: "post", path: "/enqueue-list" },
  cancel: { method: "delete", path: "/cancel" },
  runNow: { method: "post", path: "/run/:collection_slug/:collection_id" },
  dismissStaleness: { method: "post", path: "/stale/dismiss" },
  translateField: { method: "post", path: "/field" },
} as const;

export type EndpointName = keyof typeof ENDPOINTS;

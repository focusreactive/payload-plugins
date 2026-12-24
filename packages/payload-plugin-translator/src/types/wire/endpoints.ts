/**
 * Every route the admin calls, relative to `basePath`; the one place a path is spelled.
 * Not the whole HTTP surface: the document run-status read and the staleness read are registered
 * but left out, because a key here is what the client's repository selects a route by.
 * The full registered set is pinned by `server/shared/access/__tests__/everyRegisteredRouteIsGuarded.test.ts`.
 */
export const ENDPOINTS = {
  documentState: { method: "get", path: "/document-state/:collection_slug/:collection_id" },
  listState: { method: "get", path: "/list-state/:collection_slug" },
  viewDocuments: { method: "post", path: "/view-documents/:collection_slug" },
  collectionStatus: { method: "get", path: "/collection/:collection_slug" },
  enqueue: { method: "post", path: "/enqueue" },
  enqueueList: { method: "post", path: "/enqueue-list" },
  cancel: { method: "delete", path: "/cancel" },
  runNow: { method: "post", path: "/run/:collection_slug/:collection_id" },
  retry: { method: "post", path: "/retry/:collection_slug/:collection_id" },
  collectionRetry: { method: "post", path: "/retry/:collection_slug" },
  dismissStaleness: { method: "post", path: "/stale/dismiss" },
  translateField: { method: "post", path: "/field" },
  globalTranslateField: { method: "post", path: "/global/:global_slug/field" },
  globalDocumentState: { method: "get", path: "/global/:global_slug/document-state" },
  globalRunNow: { method: "post", path: "/global/:global_slug/run" },
  globalRetry: { method: "post", path: "/global/:global_slug/retry" },
  globalEnqueue: { method: "post", path: "/global/:global_slug/enqueue" },
  globalCancel: { method: "delete", path: "/global/:global_slug/cancel" },
  globalDismissStaleness: { method: "post", path: "/global/:global_slug/stale/dismiss" },
} as const;

export type EndpointName = keyof typeof ENDPOINTS;

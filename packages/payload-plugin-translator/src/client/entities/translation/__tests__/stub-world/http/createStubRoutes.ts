import type { Endpoint } from "payload";

import type {
  TranslatorAccess,
  TranslatorCapability,
} from "../../../../../../types/TranslatorAccess.types.js";
import type { RouteHandler } from "../../../../../../server/shared/http/withErrorHandler.js";
import { guardedRoute } from "../../../../../../server/modules/plugin-config/guardedRoute.js";
import { TRANSLATE } from "../../../../../../server/modules/plugin-config/rights.js";
import { ENDPOINTS, type EndpointName } from "../../../../../../types/wire/endpoints.js";

import { cancel, dismissStaleness, enqueue, enqueueList, runNow } from "./actions.js";
import { readCollectionStatus, readDocumentState, readListState } from "./reads.js";
import { translateField } from "./translateField.js";
import { delayed } from "./delayed.js";
import type { StubDeps } from "./StubDeps.js";

export type StubRoutesArgs = StubDeps & {
  access: TranslatorAccess;
  basePath: string;
  latencyMs: number;
  servesCancelAndRunNow: boolean;
};

type StubRoute = {
  name: EndpointName;
  capability: TranslatorCapability;
  handler: (deps: StubDeps) => RouteHandler;
};

const ALWAYS: readonly StubRoute[] = [
  { name: "documentState", capability: "translate", handler: readDocumentState },
  { name: "listState", capability: "translate", handler: readListState },
  { name: "collectionStatus", capability: "translate", handler: readCollectionStatus },
  { name: "enqueue", capability: "translate", handler: enqueue },
  { name: "enqueueList", capability: "translateInBulk", handler: enqueueList },
  { name: "dismissStaleness", capability: "translate", handler: dismissStaleness },
  { name: "translateField", capability: "translate", handler: translateField },
];

const STOP_AND_RUN: readonly StubRoute[] = [
  { name: "cancel", capability: "translate", handler: cancel },
  { name: "runNow", capability: "translate", handler: runNow },
];

export function createStubRoutes({
  access,
  basePath,
  latencyMs,
  servesCancelAndRunNow,
  ...deps
}: StubRoutesArgs): Endpoint[] {
  const routes = servesCancelAndRunNow ? [...ALWAYS, ...STOP_AND_RUN] : ALWAYS;

  return routes.map(({ name, capability, handler }) =>
    guardedRoute(
      {
        method: ENDPOINTS[name].method,
        path: ENDPOINTS[name].path,
        right: TRANSLATE,
        handler: delayed(handler(deps), latencyMs),
      },
      access[capability],
      `${basePath}${ENDPOINTS[name].path}`
    )
  );
}

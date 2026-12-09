import type { Endpoint } from "payload";

import type { DocumentTranslationAccess } from "../../../../../../types/DocumentTranslationAccess.types.js";
import type { TranslatorAccess } from "../../../../../../types/TranslatorAccess.types.js";
import type { RouteHandler } from "../../../../../../server/shared/http/withErrorHandler.js";
import { guardedRoute } from "../../../../../../server/modules/plugin-config/guardedRoute.js";
import { TRANSLATE } from "../../../../../../server/modules/plugin-config/rights.js";
import { ENDPOINTS, type EndpointName } from "../../../../../../types/wire/endpoints.js";

import { cancel, dismissStaleness, enqueue, enqueueList, runNow } from "./actions.js";
import { readCollectionStatus, readDocumentState, readListState } from "./reads.js";
import { translateField } from "./translateField.js";
import { delayed } from "./delayed.js";
import type { StubDeps } from "./StubDeps.js";

export type StubAccess = TranslatorAccess & Pick<DocumentTranslationAccess, "translateInBulk">;

export type StubRoutesArgs = StubDeps & {
  access: StubAccess;
  basePath: string;
  latencyMs: number;
  servesCancelAndRunNow: boolean;
};

type StubRoute = {
  name: EndpointName;
  right: keyof StubAccess;
  handler: (deps: StubDeps) => RouteHandler;
};

const ALWAYS: readonly StubRoute[] = [
  { name: "documentState", right: "translate", handler: readDocumentState },
  { name: "listState", right: "translate", handler: readListState },
  { name: "collectionStatus", right: "translate", handler: readCollectionStatus },
  { name: "enqueue", right: "translate", handler: enqueue },
  { name: "enqueueList", right: "translateInBulk", handler: enqueueList },
  { name: "dismissStaleness", right: "translate", handler: dismissStaleness },
  { name: "translateField", right: "translate", handler: translateField },
];

const STOP_AND_RUN: readonly StubRoute[] = [
  { name: "cancel", right: "translate", handler: cancel },
  { name: "runNow", right: "translate", handler: runNow },
];

export function createStubRoutes({
  access,
  basePath,
  latencyMs,
  servesCancelAndRunNow,
  ...deps
}: StubRoutesArgs): Endpoint[] {
  const routes = servesCancelAndRunNow ? [...ALWAYS, ...STOP_AND_RUN] : ALWAYS;

  return routes.map(({ name, right, handler }) =>
    guardedRoute(
      {
        method: ENDPOINTS[name].method,
        path: ENDPOINTS[name].path,
        right: TRANSLATE,
        handler: delayed(handler(deps), latencyMs),
      },
      access[right],
      `${basePath}${ENDPOINTS[name].path}`
    )
  );
}

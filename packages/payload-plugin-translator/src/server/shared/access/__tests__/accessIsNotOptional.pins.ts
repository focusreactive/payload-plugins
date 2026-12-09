/** Never imported and never run: `check-types` fails if any `@ts-expect-error` below stops being an error. */

import type { CollectionConfig, PayloadRequest } from "payload";

import { BulkDocumentTranslationDashboard } from "../../../../client/widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.export.js";
import { TranslateDocumentExport } from "../../../../client/widgets/translate-document/ui/TranslateDocument.export.js";

import type { ModuleContext } from "../../../modules/plugin-config/types.js";
import type { ConfigTimeContext } from "../../../modules/plugin-config/index.js";
import type { TranslatorAccess } from "../types.js";

declare const handler: (req: PayloadRequest) => Promise<Response>;
declare const ctx: ModuleContext;
declare const guard: TranslatorAccess;

// @ts-expect-error every route names its right: there is no "open by omission"
ctx.addRoute({ method: "get", path: "/export", handler });

// @ts-expect-error a right is a module and a name, never a bare string
ctx.addRoute({ method: "get", path: "/export", right: "translate", handler });

// @ts-expect-error the shared context carries a guard, never the absence of one
const _contextWithoutAGuard: ConfigTimeContext["access"] = undefined;

export const aGuardedRouteCompiles = () =>
  ctx.addRoute({
    method: "get",
    path: "/export",
    right: { module: "translator", right: "translate" },
    handler,
  });

declare const collection: CollectionConfig;

// @ts-expect-error the per-document control cannot be built without saying who may use it
const _controlWithoutAccess = new TranslateDocumentExport(collection);

// @ts-expect-error nor can the bulk dashboard, which used to default to granting everything
const _dashboardWithoutAccess = new BulkDocumentTranslationDashboard();

export const bothControlsCompileWhenTheyAreTold = [
  new TranslateDocumentExport(collection, guard),
  new BulkDocumentTranslationDashboard(guard),
];

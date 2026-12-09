/** Never imported and never run: `check-types` fails if any `@ts-expect-error` below stops being an error. */

import type { PayloadRequest } from "payload";

import type { ModuleContext } from "../../../modules/plugin-config/types.js";
import type { ComponentContext } from "../../../modules/plugin-config/ComponentContext.interface.js";
import type { ConfigTimeContext } from "../../../modules/plugin-config/index.js";

declare const handler: (req: PayloadRequest) => Promise<Response>;
declare const ctx: ModuleContext;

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

declare const components: ComponentContext;

components.addSlot({
  slot: "beforeListTable",
  component: { path: "/components/Export" },
  // @ts-expect-error a slot names its right: the plugin enforces it, so there is no open slot
  right: undefined,
});

// @ts-expect-error a column names its right, because a server cell reads without access control
components.addColumn({ name: "audit", cell: { path: "/components/AuditCell" } });

export const aGuardedColumnCompiles = () =>
  components.addColumn({
    name: "audit",
    cell: { path: "/components/AuditCell" },
    right: { module: "translator", right: "translate" },
  });

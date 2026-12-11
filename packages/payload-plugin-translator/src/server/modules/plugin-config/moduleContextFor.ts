import type { Endpoint, PayloadRequest } from "payload";

import { TranslatorConfigError } from "../../../core/errors/index.js";
import { holdsGate } from "../../shared/access/holdsGate.js";

import { guardedRoute } from "./guardedRoute.js";
import type { ModuleRoute, RightReference } from "./ModuleRoute.types.js";
import { modulePathPrefix } from "./modulePathPrefix.js";
import type { RightTable } from "./RightTable.js";
import { refuseABadRoutePath } from "./routePathGrammar.js";
import type { OwnedRoute } from "./routerDispatchClash.types.js";
import { TRANSLATOR_NAMESPACE } from "./builtInNames.js";
import type { ModuleContext } from "./types.js";
import type { TranslatorSettings } from "../../../settings.js";

type ModuleContextDeps = {
  moduleName: string;
  isBuiltIn: boolean;
  settings: Pick<TranslatorSettings, "basePath">;
  collections: readonly string[];
  rights: RightTable;
  register(endpoint: Endpoint, owner: OwnedRoute["owner"]): void;
};

export function moduleContextFor(deps: ModuleContextDeps): ModuleContext {
  const { moduleName, isBuiltIn, settings, collections, rights, register } = deps;
  const prefix = modulePathPrefix(moduleName, isBuiltIn);

  const gateOf = (reference: RightReference) => {
    if (reference.module !== moduleName && reference.module !== TRANSLATOR_NAMESPACE) {
      throw new TranslatorConfigError(
        `payload-plugin-translator: module "${moduleName}" names the right ` +
          `"${reference.module}.${reference.right}". A module may name its own name or "translator".`
      );
    }
    const gate = rights.resolve(reference);
    if (!gate) {
      throw new TranslatorConfigError(
        `payload-plugin-translator: module "${moduleName}" names the right ` +
          `"${reference.module}.${reference.right}", which does not exist. ` +
          "Declare it in the module's `rights`."
      );
    }
    return gate;
  };

  return Object.freeze({
    settings: Object.freeze({ basePath: settings.basePath }),
    collections: Object.freeze([...collections]),
    addRoute(route: ModuleRoute): void {
      refuseABadRoutePath(moduleName, route.path);
      register(
        guardedRoute(route, gateOf(route.right), `${settings.basePath}${prefix}${route.path}`),
        { module: moduleName, builtIn: isBuiltIn }
      );
    },
    rightCheck(reference: RightReference): (req: PayloadRequest) => Promise<boolean> {
      const gate = gateOf(reference);
      return (req) => holdsGate(gate, req);
    },
  });
}

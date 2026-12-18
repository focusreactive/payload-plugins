import type { Endpoint, PayloadRequest } from "payload";

import { TranslatorConfigError } from "../../../core/errors/index";
import { holdsGate } from "../../shared/access/holdsGate";

import { guardedRoute } from "./guardedRoute";
import type { ModuleRoute, RightReference } from "./ModuleRoute.types";
import { modulePathPrefix } from "./modulePathPrefix";
import type { RightTable } from "./RightTable";
import { refuseABadRoutePath } from "./routePathGrammar";
import type { OwnedRoute } from "./routerDispatchClash.types";
import { TRANSLATOR_NAMESPACE } from "./builtInNames";
import type { ModuleContext } from "./types";
import type { TranslatorSettings } from "../../../settings";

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

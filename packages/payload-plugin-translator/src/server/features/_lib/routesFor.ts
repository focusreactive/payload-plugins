import type { ModuleRoute } from "../../modules/plugin-config/ModuleRoute.types.js";
import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";

export function routesFor(
  managed: ManagedDocuments,
  collectionRoute: ModuleRoute,
  globalRoute: ModuleRoute
): ModuleRoute[] {
  return managed.globals.size === 0 ? [collectionRoute] : [collectionRoute, globalRoute];
}

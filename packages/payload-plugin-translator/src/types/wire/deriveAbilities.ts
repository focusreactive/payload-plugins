import type { Abilities } from "./TranslateKitConfig.js";
import type { RouteRef } from "./RouteRef.types.js";
import { ENDPOINTS, type EndpointName } from "./endpoints.js";

export const routeKey = (route: RouteRef): string => {
  return `${route.method} ${route.path}`;
};

export function deriveAbilities(registered: readonly RouteRef[], basePath: string): Abilities {
  const keys = new Set(registered.map(routeKey));
  const has = (name: EndpointName): boolean => {
    const { method, path } = ENDPOINTS[name];
    return keys.has(routeKey({ method, path: `${basePath}${path}` }));
  };

  return {
    translate: has("enqueue"),
    cancel: has("cancel"),
    runNow: has("runNow"),
    staleness: has("dismissStaleness"),
    translateField: has("translateField"),
    listState: has("listState"),
  };
}

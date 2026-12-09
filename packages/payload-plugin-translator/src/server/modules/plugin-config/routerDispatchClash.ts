import type { DispatchClash, OwnedRoute } from "./routerDispatchClash.types.js";

const GLOBALS = "globals";

const firstSegmentOf = (path: string): string => {
  return path.split("/").find(Boolean) ?? "";
};

/**
 * Payload 3.90 `handleEndpoints` reads a first segment that starts with `globals` or names a collection before `config.endpoints`.
 */
export function routerDispatchClashes(
  registered: readonly OwnedRoute[],
  basePath: string,
  slugs: Iterable<string>
): DispatchClash[] {
  const bySlug: Record<string, true> = {};
  for (const slug of slugs) bySlug[slug] = true;

  const bySegment = new Map<string, OwnedRoute[]>();
  for (const route of registered) {
    const segment = firstSegmentOf(route.path);
    if (!bySlug[segment] && !segment.startsWith(GLOBALS)) continue;
    bySegment.set(segment, [...(bySegment.get(segment) ?? []), route]);
  }

  return [...bySegment].map(([segment, routes]) => {
    const [first] = routes;
    const isHostModule = basePath === "" && first !== undefined && !first.owner.builtIn;
    return {
      firstSegment: segment,
      routes: routes.map(({ method, path }) => ({ method, path })),
      modules: [...new Set(routes.map((route) => route.owner.module))],
      fix:
        isHostModule && first.owner.module === segment
          ? { kind: "module", name: segment }
          : { kind: "basePath" },
    };
  });
}

export function dispatchClashMessage(
  clash: DispatchClash,
  basePath: string,
  components: string
): string {
  const routes = clash.routes.map(({ method, path }) => `${method} ${path}`).join(", ");
  const first =
    clash.fix.kind === "module"
      ? `Rename the module "${clash.fix.name}"`
      : `Change basePath ("${basePath}")`;
  return (
    `payload-plugin-translator: Payload's router reads "${clash.firstSegment}" as a collection or a ` +
    `globals path before it reads endpoints, so these routes are never reached: ${routes}. ` +
    `${first}, or rename the module, or rename the collection "${clash.firstSegment}"; ` +
    `the collection may belong to another plugin.${components}`
  );
}

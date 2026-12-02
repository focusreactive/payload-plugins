import { type Config, defaults } from "payload";

import { RSC } from "../constants.js";
import { withDependencies } from "../sidebar/dependencies.js";
import type { AdminKitOptions } from "../types.js";

const reservedReason = (path: string, routes: string[]): string | undefined => {
  if (path === "/") {
    return "it is the dashboard";
  }
  if (
    ["/collections", "/globals"].some((prefix) => path === prefix || path.startsWith(`${prefix}/`))
  ) {
    return "Payload serves collections and globals there";
  }
  return routes.includes(path) ? "it is one of admin.routes" : undefined;
};

export const applyViews = (config: Config, options: AdminKitOptions): Config => {
  const views = Object.entries(options.views ?? {});
  if (views.length === 0) {
    return config;
  }

  const routes: string[] = Object.values({ ...defaults.admin?.routes, ...config.admin?.routes });
  const existing = Object.entries(config.admin?.components?.views ?? {});
  const seen = new Map<string, string>();
  for (const [key, view] of views) {
    const reason = reservedReason(view.path, routes);
    if (reason) {
      throw new Error(`admin-kit: view "${key}" cannot use the path "${view.path}": ${reason}.`);
    }
    const id = `admin-kit-${key}`;
    if (existing.some(([name]) => name === id)) {
      throw new Error(
        `admin-kit: view "${key}" cannot be registered: admin.components.views.${id} already exists.`
      );
    }
    const served = existing.find(
      ([, current]) => typeof current === "object" && current?.path === view.path
    );
    if (served) {
      throw new Error(
        `admin-kit: view "${key}" cannot use the path "${view.path}": admin.components.views.${served[0]} already serves it.`
      );
    }
    const other = seen.get(view.path);
    if (other) {
      throw new Error(`admin-kit: views "${other}" and "${key}" both use the path "${view.path}".`);
    }
    seen.set(view.path, key);
  }

  return withDependencies(
    {
      ...config,
      admin: {
        ...config.admin,
        components: {
          ...config.admin?.components,
          views: {
            ...config.admin?.components?.views,
            ...Object.fromEntries(
              views.map(([key, view]) => [
                `admin-kit-${key}`,
                {
                  path: view.path,
                  exact: true,
                  Component: { path: `${RSC}#ProtectedView`, serverProps: { viewKey: key } },
                },
              ])
            ),
          },
        },
      },
    },
    views.flatMap(([, view]) => [view.Component, view.icon])
  );
};

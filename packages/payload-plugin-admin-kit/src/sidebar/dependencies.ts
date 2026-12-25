import type { Config, PayloadComponent } from "payload";
import { parsePayloadComponent } from "payload/shared";

const importPath = (component: PayloadComponent): string | undefined => {
  const parsed = parsePayloadComponent(component);
  if (!parsed) {
    return undefined;
  }
  return parsed.exportName === "default" ? parsed.path : `${parsed.path}#${parsed.exportName}`;
};

export const withDependencies = (
  config: Config,
  components: (PayloadComponent | undefined)[]
): Config => {
  const paths = components.flatMap((component) => {
    const path = component === undefined ? undefined : importPath(component);
    return path ? [path] : [];
  });
  if (paths.length === 0) {
    return config;
  }
  return {
    ...config,
    admin: {
      ...config.admin,
      dependencies: {
        ...config.admin?.dependencies,
        ...Object.fromEntries(
          paths.map((path) => [`admin-kit:${path}`, { path, type: "component" as const }])
        ),
      },
    },
  };
};

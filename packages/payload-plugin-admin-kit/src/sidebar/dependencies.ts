import type { Config, PayloadComponent } from "payload";

const importPath = (component: PayloadComponent): string | undefined => {
  if (!component) {
    return undefined;
  }
  if (typeof component === "string") {
    return component;
  }
  return component.exportName ? `${component.path}#${component.exportName}` : component.path;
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

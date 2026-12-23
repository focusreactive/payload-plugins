import { PACKAGE_NAME } from "./constants";

const LOCAL_PATH_PREFIXES = ["@/", "./", "../"];

export function getPluginComponentPath(
  packageName: string | undefined,
  componentPath: string,
  componentName: string,
  entry: "client" | "rsc" = "client"
): string {
  const resolvedName = packageName ?? PACKAGE_NAME;

  if (LOCAL_PATH_PREFIXES.some((prefix) => resolvedName.startsWith(prefix))) {
    return `${resolvedName}/${componentPath}#${componentName}`;
  }

  return `${resolvedName}/${entry}#${componentName}`;
}

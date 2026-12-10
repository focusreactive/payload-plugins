import type { Config } from "payload";

import type { ComponentTarget } from "./ComponentContext.interface.js";

export const targetKey = (target: ComponentTarget): string => {
  return `${target.path}#${target.exportName ?? "default"}`;
};

/**
 * The host's target is named only in `serverProps`, which Payload's import map generator does not
 * read.
 */
export function addToImportMap(config: Config, target: ComponentTarget): void {
  config.admin ??= {};
  config.admin.dependencies ??= {};
  config.admin.dependencies[`translator-target:${targetKey(target)}`] = {
    type: "component",
    path: target.exportName ? `${target.path}#${target.exportName}` : target.path,
  };
}

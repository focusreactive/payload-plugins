import type { SanitizedConfig } from "payload";

import type { AdminKitOptions } from "./types";

type Names = Partial<Record<"collection" | "global" | "queue" | "view", string[]>>;

export const unknownNames = (
  config: Pick<SanitizedConfig, "collections" | "globals">,
  options: AdminKitOptions,
  names: Names
): string[] => {
  const known = {
    collection: new Set(config.collections.map(({ slug }) => slug)),
    global: new Set(config.globals.map(({ slug }) => slug)),
    queue: new Set(Object.keys(options.queues ?? {})),
    view: new Set(Object.keys(options.views ?? {})),
  };
  return (["collection", "global", "queue", "view"] as const).flatMap((kind) =>
    (names[kind] ?? [])
      .filter((name) => !known[kind].has(name))
      .map((name) => `the ${kind} "${name}"`)
  );
};

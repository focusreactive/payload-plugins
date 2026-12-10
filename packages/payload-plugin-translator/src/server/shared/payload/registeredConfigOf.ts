import type { CollectionSlug, Payload } from "payload";

import type { RegisteredConfig, RegisteredTarget } from "./RegisteredConfig.types.js";

export function registeredConfigOf(
  payload: Payload,
  target: RegisteredTarget
): RegisteredConfig | undefined {
  switch (target.kind) {
    case "collection":
      return payload.collections[target.collection as CollectionSlug]?.config;
    case "global":
      return payload.globals.config.find((config) => config.slug === target.global);
    default:
      return target satisfies never;
  }
}

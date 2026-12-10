import type { CollectionConfig, SanitizedGlobalConfig } from "payload";

import type {
  CollectionAddress,
  GlobalAddress,
} from "../../../core/domain/document-address/DocumentAddress.types.js";

export type RegisteredTarget = Pick<CollectionAddress, "kind" | "collection"> | GlobalAddress;

export type RegisteredConfig = CollectionConfig | SanitizedGlobalConfig;

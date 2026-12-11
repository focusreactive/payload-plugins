import type { CollectionConfig, GlobalConfig } from "payload";

import { withAutoTranslate } from "../auto-translate-config.js";

declare const collection: CollectionConfig;
declare const global: GlobalConfig;

export const aCollectionComesBackACollection: CollectionConfig = withAutoTranslate(collection, {
  targets: ["de"],
});

export const aGlobalComesBackAGlobal: GlobalConfig = withAutoTranslate(global, {
  targets: ["de"],
});

// @ts-expect-error a global does not come back as a collection
export const notACollection: CollectionConfig = withAutoTranslate(global, { targets: ["de"] });

// @ts-expect-error a collection does not come back as a global
export const notAGlobal: GlobalConfig = withAutoTranslate(collection, { targets: ["de"] });

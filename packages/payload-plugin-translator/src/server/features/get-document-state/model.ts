import type { CollectionSlug } from "payload";

import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { SourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter.js";
import type { ProvenanceAccess } from "../../modules/plugin-config/index.js";
import type { TranslatableTextPresence } from "../../../core/domain/content-projection/holdsTranslatableText.js";

export type GetDocumentStateConfig = {
  availableCollections: ReadonlySet<string>;
  schemaMap: CollectionSchemaMap;
  fingerprintOf: SourceFingerprinter;
  holdsText: TranslatableTextPresence;
  failedWindowMs: number;
  provenance?: ProvenanceAccess;
};

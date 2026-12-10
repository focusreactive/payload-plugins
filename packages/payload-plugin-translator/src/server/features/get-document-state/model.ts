import type { PayloadRequest } from "payload";

import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types.js";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap.js";
import type { SourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter.js";
import type { ProvenanceAccess } from "../../modules/plugin-config/index.js";
import type { TranslatableTextPresence } from "../../../core/domain/content-projection/holdsTranslatableText.js";

export type GetDocumentStateConfig = {
  managed: ManagedDocuments;
  schemaMap: CollectionSchemaMap;
  fingerprintOf: SourceFingerprinter;
  holdsText: TranslatableTextPresence;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
  failedWindowMs: number;
  provenance?: ProvenanceAccess;
};

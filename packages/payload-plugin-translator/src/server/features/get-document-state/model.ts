import type { PayloadRequest } from "payload";

import type { ManagedDocuments } from "../../shared/payload/ManagedDocuments.types";
import type { CollectionSchemaMap } from "../../../types/CollectionSchemaMap";
import type { SourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter";
import type { ProvenanceAccess } from "../../modules/plugin-config/index";
import type { TranslatableTextPresence } from "../../../core/domain/content-projection/holdsTranslatableText";

export type GetDocumentStateConfig = {
  managed: ManagedDocuments;
  schemaMap: CollectionSchemaMap;
  fingerprintOf: SourceFingerprinter;
  holdsText: TranslatableTextPresence;
  mayManageJobs(req: PayloadRequest): Promise<boolean>;
  failedWindowMs: number;
  provenance?: ProvenanceAccess;
};

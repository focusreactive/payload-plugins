export type { ProvenanceStoreFactory } from "./Provenance.store";
export { ProvenanceRecorder } from "./ProvenanceRecorder.service";
export { DocumentStaleness } from "./DocumentStaleness.service";
export type { LocaleStaleness } from "./DocumentStaleness.service";
export { PROVENANCE_MODULE } from "./Provenance.module";
export { configureProvenance, documentStalenessIo, recorderIo } from "./Provenance.wiring";
export type { DocumentStalenessFactory, ProvenanceRecorderFactory } from "./Provenance.wiring";

export type { ProvenanceStoreFactory } from "./Provenance.store.js";
export { ProvenanceRecorder } from "./ProvenanceRecorder.service.js";
export { DocumentStaleness } from "./DocumentStaleness.service.js";
export type { LocaleStaleness } from "./DocumentStaleness.service.js";
export { PROVENANCE_MODULE } from "./Provenance.module.js";
export { configureProvenance, documentStalenessIo, recorderIo } from "./Provenance.wiring.js";
export type { DocumentStalenessFactory, ProvenanceRecorderFactory } from "./Provenance.wiring.js";

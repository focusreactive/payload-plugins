import {
  sourceFingerprinter,
  type SchemaLookup,
  type SourceFingerprinter,
} from "../../../../../core/domain/content-projection/sourceFingerprinter";
import { translationLanguages } from "../../../../features/_lib/index";

export const fingerprintsOf = (schemas: SchemaLookup): SourceFingerprinter =>
  sourceFingerprinter(schemas, translationLanguages());

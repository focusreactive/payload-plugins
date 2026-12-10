import type { GuardedTargetSource } from "../../../types/GuardedTargetSource.types.js";
import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport.js";

export type GuardedEntry = (source: GuardedTargetSource) => RawPayloadComponentExport;

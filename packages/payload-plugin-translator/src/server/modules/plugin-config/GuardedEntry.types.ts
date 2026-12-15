import type { GuardedTargetSource } from "../../../types/GuardedTargetSource.types";
import type { RawPayloadComponentExport } from "../../../types/PayloadComponentExport";

export type GuardedEntry = (source: GuardedTargetSource) => RawPayloadComponentExport;

import type {
  FieldFingerprints,
  SourceHash,
} from "../content-projection/computeFieldFingerprints.js";
import type { LeafAddress } from "../content-projection/idPath.js";

import { type LeafVerdict, isOwed, leafVerdicts } from "./leafVerdicts.js";
import type { ProvenanceReceipt } from "./ProvenanceStore.interface.js";

import { type RecordedClaim, type RecordedFingerprints, UNANSWERED } from "./SourceFingerprint.js";

type OwedByLeaf = Readonly<Record<LeafAddress, boolean>>;

const sameFields = (stored: RecordedFingerprints, current: FieldFingerprints): boolean => {
  const addresses = Object.keys(stored);
  return (
    addresses.length === Object.keys(current).length &&
    addresses.every((address) => stored[address] === current[address])
  );
};

export function isRecordStale(
  record: ProvenanceReceipt,
  currentFields: FieldFingerprints
): boolean {
  const recorded = record.sourceFingerprint;
  return recorded === null || !sameFields(recorded, currentFields);
}

export function changedLeaves(
  recorded: RecordedFingerprints,
  currentFields: FieldFingerprints
): OwedByLeaf {
  const verdicts = leafVerdicts(recorded, currentFields);
  return Object.fromEntries(
    Object.entries(verdicts).map(([address, verdict]) => [address, isOwed(verdict)])
  );
}

export function driftedAddresses(
  recorded: RecordedFingerprints,
  currentFields: FieldFingerprints
): LeafAddress[] {
  return Object.entries(leafVerdicts(recorded, currentFields))
    .filter(([, verdict]) => isOwed(verdict))
    .map(([address]) => address);
}

function keptClaim(verdict: LeafVerdict, current: SourceHash): RecordedClaim | undefined {
  if (verdict === "unrecorded") return undefined;
  if (verdict === "unanswered") return UNANSWERED;
  return current;
}

export function keptFingerprint(
  recorded: RecordedFingerprints | null,
  currentFields: FieldFingerprints
): RecordedFingerprints {
  if (recorded === null) return currentFields;

  const verdicts = leafVerdicts(recorded, currentFields);
  const kept: Record<LeafAddress, RecordedClaim> = {};
  for (const [address, current] of Object.entries(currentFields)) {
    const claim = keptClaim(verdicts[address], current);
    if (claim !== undefined) kept[address] = claim;
  }
  return kept;
}

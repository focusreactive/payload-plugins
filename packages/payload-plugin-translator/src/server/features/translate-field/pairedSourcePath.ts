import { findFieldByPath, type FieldLike } from "../../../core/kernel/field-traversal/index.js";
import { pairRows } from "../../../core/domain/row-pairing/index.js";
import { getByPath } from "../../shared/index.js";
import type { UnpairedBecause } from "./PairedSourcePath.types.js";

type SourcePath = { kind: "path"; path: string } | { kind: "unpaired"; because: UnpairedBecause };

const rowsAt = (doc: Record<string, unknown>, segments: readonly string[]): unknown[] => {
  const value = getByPath(doc, segments.join("."));
  return Array.isArray(value) ? value : [];
};

/**
 * The path in the source document of the field a form path names in the target. At each index into
 * a list whose rows are the locale's own, the target row's position is replaced by its pair's
 * position in the source; positions in shared lists name the same row in every locale.
 */
export function pairedSourcePath(
  fields: FieldLike[],
  segments: readonly string[],
  documents: { source: Record<string, unknown>; target: Record<string, unknown> }
): SourcePath {
  const found = findFieldByPath(fields, [...segments], documents.target);
  if (found.status === "own-row-missing") return { kind: "unpaired", because: "unsaved" };
  if (found.status !== "leaf") return { kind: "path", path: segments.join(".") };

  const mapped = [...segments];
  for (const step of found.ownRows) {
    const pairing = pairRows(
      rowsAt(documents.source, mapped.slice(0, step.at)),
      rowsAt(documents.target, segments.slice(0, step.at)),
      { by: "link", isBlocks: step.isBlocks }
    );
    const answer = pairing.targets[Number(segments[step.at])];
    if (answer === undefined) return { kind: "unpaired", because: "unsaved" };
    if (answer.kind === "alone") return { kind: "unpaired", because: answer.because };
    mapped[step.at] = String(answer.source);
  }
  return { kind: "path", path: mapped.join(".") };
}

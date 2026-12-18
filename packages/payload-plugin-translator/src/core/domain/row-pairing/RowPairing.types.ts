export type RowIndex = number;

export type TargetRowAnswer =
  | { kind: "paired"; source: RowIndex }
  | { kind: "alone"; because: "no-link" | "dangling" | "claimed" | "type-differs" };

export type RowPairing = {
  readonly targets: readonly TargetRowAnswer[];
  readonly targetOfSource: readonly (RowIndex | null)[];
};

export type PairBy = "link" | "id";

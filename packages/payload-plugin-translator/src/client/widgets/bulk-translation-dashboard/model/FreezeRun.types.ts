export type FreezeOutcome =
  | { kind: "withdrawn" }
  | { kind: "too-many"; total: number }
  | { kind: "added"; count: number; total: number; listed: number }
  | { kind: "failed"; totalDocs: number; pageCount: number };

export type FreezeRun = {
  pending: boolean;
  outcome: FreezeOutcome | undefined;
  submittedAt: number;
};

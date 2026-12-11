export type UnmatchedSummary = {
  documentsWithUnmatched: number;
  documentsRead: number;
  mostInOneDocument: number;
  unchecked: boolean;
  asks: boolean;
};

export type UnmatchedRead = { state: "unread" } | { state: "read"; summary: UnmatchedSummary };

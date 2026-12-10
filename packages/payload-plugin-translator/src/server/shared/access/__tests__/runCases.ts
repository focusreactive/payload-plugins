export type RunCase = {
  name: string;
  requester: { id: string; collection: string } | null;
  manageJobs: boolean;
  mayUpdateDocument: boolean;
  mayAct: boolean;
};

export const SIGNED_IN = { id: "anna", collection: "users" };
const ANOTHER = { id: "bob", collection: "users" };

export const RUN_CASES: readonly RunCase[] = [
  {
    name: "the caller's own run",
    requester: SIGNED_IN,
    manageJobs: false,
    mayUpdateDocument: true,
    mayAct: true,
  },
  {
    name: "another user's run without the right to manage jobs",
    requester: ANOTHER,
    manageJobs: false,
    mayUpdateDocument: true,
    mayAct: false,
  },
  {
    name: "another user's run with the right to manage jobs",
    requester: ANOTHER,
    manageJobs: true,
    mayUpdateDocument: true,
    mayAct: true,
  },
  {
    name: "a run with no requester, for a holder of the right to manage jobs",
    requester: null,
    manageJobs: true,
    mayUpdateDocument: true,
    mayAct: false,
  },
  {
    name: "the caller's own run on a document they may not update",
    requester: SIGNED_IN,
    manageJobs: true,
    mayUpdateDocument: false,
    mayAct: false,
  },
];

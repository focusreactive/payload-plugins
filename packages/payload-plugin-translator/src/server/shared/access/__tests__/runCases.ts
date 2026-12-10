export type RunCase = {
  name: string;
  requester: { id: string; collection: string } | null;
  manageJobs: boolean;
  mayUpdateDocument: boolean;
  may: { run: boolean; cancel: boolean };
};

export const SIGNED_IN = { id: "anna", collection: "users" };
const ANOTHER = { id: "bob", collection: "users" };

export const RUN_CASES: readonly RunCase[] = [
  {
    name: "the caller's own run",
    requester: SIGNED_IN,
    manageJobs: false,
    mayUpdateDocument: true,
    may: { run: true, cancel: true },
  },
  {
    name: "another user's run without the right to manage jobs",
    requester: ANOTHER,
    manageJobs: false,
    mayUpdateDocument: true,
    may: { run: false, cancel: false },
  },
  {
    name: "another user's run with the right to manage jobs",
    requester: ANOTHER,
    manageJobs: true,
    mayUpdateDocument: true,
    may: { run: true, cancel: true },
  },
  {
    name: "a run with no requester, for a holder of the right to manage jobs",
    requester: null,
    manageJobs: true,
    mayUpdateDocument: true,
    may: { run: false, cancel: true },
  },
  {
    name: "a run with no requester, without the right to manage jobs",
    requester: null,
    manageJobs: false,
    mayUpdateDocument: true,
    may: { run: false, cancel: false },
  },
  {
    name: "the caller's own run on a document they may not update",
    requester: SIGNED_IN,
    manageJobs: true,
    mayUpdateDocument: false,
    may: { run: false, cancel: false },
  },
];

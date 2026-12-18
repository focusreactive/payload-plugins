/**
 * The answers of the gates the routes ask, taken at page render; the server may still refuse later.
 * A flag is false when its gate is missing or nobody is signed in.
 */
export type UserRights = {
  translate: boolean;
  manageJobs: boolean;
};

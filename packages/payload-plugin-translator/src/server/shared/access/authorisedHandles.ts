import type { PayloadRequest } from "payload";

import type { RunAssignment, RunHandle } from "../../modules/task-runner/types.js";
import type { TranslatorAccess } from "../../../types/TranslatorAccess.types.js";

import type { AuthorisedHandle } from "./authorised.js";
import { holdsCapability } from "./holdsCapability.js";
import { refusedPerCollection } from "./refusedPerCollection.js";

function asHandles(handles: readonly RunHandle[]): AuthorisedHandle[] {
  return handles as AuthorisedHandle[];
}

function queuedBy(run: RunAssignment, user: PayloadRequest["user"]): boolean {
  const requester = run.startedBy;
  if (requester === null || !user) return false;
  return String(requester.id) === String(user.id) && requester.collection === user.collection;
}

/**
 * Two questions, both of which must pass: may the caller act on this run at all, and may they edit
 * the document it writes to. The first is their own run, or the right to act on work that is not.
 *
 * A run that records no requester — a save with no actor behind it produces one — is nobody's, so
 * it takes that right too. Reading an absent name as "everyone's" would hand it to anyone who may
 * translate; refusing it to everyone would leave such a run with nothing able to clear it, and
 * clearing work that is not yours is what the right is for.
 *
 * This answers whether a caller may ACT on a run. Starting one is a further question its own route
 * answers first, and answers differently: a run with no requester has nobody to run it as.
 */
export async function authorisedHandles(query: {
  req: PayloadRequest;
  access: TranslatorAccess;
  runs: readonly RunAssignment[];
}): Promise<{ authorised: AuthorisedHandle[]; refused: RunHandle[] }> {
  const { req, access, runs } = query;
  const isRefused = await refusedPerCollection(req.payload, req.user, runs);
  const someoneElses = runs.some((run) => !queuedBy(run, req.user));
  const managesOthers = someoneElses ? await holdsCapability(access, req, "manageJobs") : false;

  const authorised: RunHandle[] = [];
  const refused: RunHandle[] = [];
  for (const run of runs) {
    const mayAct = queuedBy(run, req.user) || managesOthers;
    (mayAct && !isRefused(run) ? authorised : refused).push(run.handle);
  }
  return { authorised: asHandles(authorised), refused };
}

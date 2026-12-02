import type { Caller } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest, TypedUser } from "payload";

import type { Task } from "../../modules/task-runner/types.js";
import type { TranslatorAccess } from "./capabilities.js";
import { holds } from "./capabilities.js";

export type JobRightsArgs = {
  req: PayloadRequest;
  caller: Caller;
  user: TypedUser;
  access: TranslatorAccess;
};

const queuedBy = (task: Task, user: TypedUser): boolean =>
  task.requester != null &&
  task.requester.userCollection === user.collection &&
  String(task.requester.userId) === String(user.id);

/**
 * Whether the caller may cancel or run a job: it must be theirs, or they must hold `manageJobs`, and
 * in either case they must be able to update the document the job writes to.
 */
export async function jobRights({
  req,
  caller,
  user,
  access,
}: JobRightsArgs): Promise<(task: Task) => Promise<boolean>> {
  const managesJobs = await holds(access.manageJobs, req);
  const updatable = new Map<string, Promise<boolean>>();
  const mayUpdate = (task: Task) => {
    const { collectionSlug, collectionId } = task.input;
    const key = `${collectionSlug}\u0000${collectionId}`;
    let answer = updatable.get(key);
    if (!answer) {
      answer = caller.can("update", { collection: collectionSlug, id: collectionId });
      updatable.set(key, answer);
    }
    return answer;
  };
  return async (task) => (managesJobs || queuedBy(task, user)) && (await mayUpdate(task));
}

export async function everyAllowed(
  tasks: Task[],
  allowed: (task: Task) => Promise<boolean>
): Promise<boolean> {
  const answers = await Promise.all(tasks.map(allowed));
  return answers.every(Boolean);
}

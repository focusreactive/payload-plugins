import { type Caller, type PanelHandlerArgs, project } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, PayloadRequest, TypedUser } from "payload";

import type { Task } from "../../modules/task-runner/types.js";
import type { TranslatorAccess } from "./capabilities.js";
import { holds } from "./capabilities.js";

export type JobAction = "run" | "cancel";

export type JobRightsArgs = {
  req: PayloadRequest;
  caller: Caller;
  system: PanelHandlerArgs<unknown>["system"];
  user: TypedUser;
  access: TranslatorAccess;
  tasks: Task[];
  action: JobAction;
};

const queuedBy = (task: Task, user: TypedUser): boolean =>
  task.requester != null &&
  task.requester.userCollection === user.collection &&
  String(task.requester.userId) === String(user.id);

const documentKey = ({ input }: Task) => `${input.collectionSlug}\u0000${input.collectionId}`;

async function existingDocuments(
  system: JobRightsArgs["system"],
  tasks: Task[]
): Promise<Set<string>> {
  const idsByCollection = new Map<CollectionSlug, Set<string>>();
  for (const { input } of tasks) {
    const ids = idsByCollection.get(input.collectionSlug) ?? new Set();
    idsByCollection.set(input.collectionSlug, ids.add(String(input.collectionId)));
  }
  const found = await Promise.all(
    [...idsByCollection].map(async ([collection, ids]) => {
      const result = await system(
        "tell a deleted document from one the caller may not edit, so a job its deletion left behind stays cancellable and is never run; only the ids leave this check"
      ).find({
        collection,
        pagination: false,
        depth: 0,
        select: {},
        where: { id: { in: [...ids] } },
      });
      return project(result, ({ docs }) => docs.map((doc) => `${collection}\u0000${doc.id}`));
    })
  );
  return new Set(found.flat());
}

/**
 * Whether the caller may run or cancel each job: it must be theirs, or they must hold `manageJobs`,
 * and they must be able to update the document the job writes to. A job whose document was deleted
 * can still be cancelled, and is never run.
 */
export async function jobRights({
  req,
  caller,
  system,
  user,
  access,
  tasks,
  action,
}: JobRightsArgs): Promise<(task: Task) => boolean> {
  const managesJobs = await holds(access.manageJobs, req);
  const ownedOrManaged = (task: Task) => managesJobs || queuedBy(task, user);
  const candidates = tasks.filter(ownedOrManaged);
  const existing = await existingDocuments(system, candidates);

  const documents = new Map(
    candidates
      .filter((task) => existing.has(documentKey(task)))
      .map((task) => [documentKey(task), task.input])
  );
  const updatable = new Set(
    (
      await Promise.all(
        [...documents].map(async ([key, { collectionSlug, collectionId }]) =>
          (await caller.can("update", { collection: collectionSlug, id: collectionId }))
            ? key
            : null
        )
      )
    ).filter((key) => key !== null)
  );

  return (task) => {
    if (!ownedOrManaged(task)) return false;
    const key = documentKey(task);
    if (!existing.has(key)) return action === "cancel";
    return updatable.has(key);
  };
}

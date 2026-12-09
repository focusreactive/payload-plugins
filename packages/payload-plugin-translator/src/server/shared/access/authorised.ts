import type { CollectionSlug, PayloadRequest } from "payload";

import { TranslatorBug } from "../../../core/errors/index.js";
import type { ID, RunHandle, TaskInput } from "../../modules/task-runner/types.js";
import type { Requester } from "../payload/RequestScope.shapes.js";

import { refusedPerCollection } from "./refusedPerCollection.js";

declare const workWasAskedAbout: unique symbol;
declare const handleWasAskedAbout: unique symbol;

/**
 * One locale of one document the rules were asked about. A runner reads the four fields and hands
 * the work back; what the request asked for and who asked travel with it where only the plugin reads
 * them, so a runner can neither widen a run nor leave it without an owner.
 *
 * @since 1.0.0
 */
export type AuthorisedWork = {
  readonly collectionSlug: CollectionSlug;
  readonly collectionId: ID;
  readonly sourceLng: string;
  readonly targetLng: string;
  readonly [workWasAskedAbout]: true;
};
export type AuthorisedHandle = RunHandle & { readonly [handleWasAskedAbout]: true };

/**
 * What the request asked of one locale, and who asked.
 */
export type WorkAsk = Omit<TaskInput, keyof AuthorisedWork> & { requester: Requester | null };

const asks = new WeakMap<AuthorisedWork, WorkAsk>();

const asWork = (tasks: readonly TaskInput[], requester: Requester | null): AuthorisedWork[] => {
  return tasks.map((task) => {
    const { collectionSlug, collectionId, sourceLng, targetLng, ...ask } = task;
    const work = {
      collectionSlug,
      collectionId: String(collectionId),
      sourceLng,
      targetLng,
    } as AuthorisedWork;
    asks.set(work, { ...ask, requester });
    return work;
  });
};

export const askOf = (work: AuthorisedWork): WorkAsk => {
  const ask = asks.get(work);
  if (ask === undefined) throw new TranslatorBug("work reached the queue without being admitted");
  return ask;
};

type Split<Authorised, Refused> = { authorised: Authorised[]; refused: Refused[] };

export async function authorisedWork(query: {
  payload: PayloadRequest["payload"];
  user: PayloadRequest["user"];
  requester: Requester | null;
  tasks: readonly TaskInput[];
}): Promise<Split<AuthorisedWork, ID>> {
  const { payload, user, requester, tasks } = query;
  const isRefused = await refusedPerCollection(payload, user, tasks);

  const refusedIds = new Set(tasks.filter(isRefused).map((task) => String(task.collectionId)));
  return {
    authorised: asWork(
      tasks.filter((task) => !isRefused(task)),
      requester
    ),
    refused: [...refusedIds],
  };
}

/**
 * Work the editor's own save produced, authorised by that save rather than by an ask. Asking here
 * would run a host callback inside the editor's `afterChange`, where a throw rolls their save back —
 * and it would only pre-empt a refusal the worker reaches anyway, before it spends.
 */
export function authorisedByTheSave(
  tasks: readonly TaskInput[],
  requester: Requester | null
): AuthorisedWork[] {
  return asWork(tasks, requester);
}

/**
 * Work over a whole collection, standing on the host's `read` rule instead of an ask: the caller
 * must have obtained these ids through a read that named the reader, which nothing here can check.
 * Asking the `update` rule would cost one evaluation per document in the collection.
 */
export function authorisedByTheReadFilter(
  tasks: readonly TaskInput[],
  requester: Requester | null
): AuthorisedWork[] {
  return asWork(tasks, requester);
}

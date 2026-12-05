import type { PayloadRequest } from "payload";

import type { ID, RunHandle, TaskInput } from "../../modules/task-runner/types.js";

import { refusedPerCollection } from "./refusedPerCollection.js";

declare const workWasAskedAbout: unique symbol;
declare const handleWasAskedAbout: unique symbol;

export type AuthorisedWork = TaskInput & { readonly [workWasAskedAbout]: true };
export type AuthorisedHandle = RunHandle & { readonly [handleWasAskedAbout]: true };
const asWork = (tasks: readonly TaskInput[]): AuthorisedWork[] => tasks as AuthorisedWork[];

type Split<Authorised, Refused> = { authorised: Authorised[]; refused: Refused[] };

export async function authorisedWork(query: {
  payload: PayloadRequest["payload"];
  user: PayloadRequest["user"];
  tasks: readonly TaskInput[];
}): Promise<Split<AuthorisedWork, ID>> {
  const { payload, user, tasks } = query;
  const isRefused = await refusedPerCollection(payload, user, tasks);

  const refusedIds = new Set(tasks.filter(isRefused).map((task) => String(task.collectionId)));
  return {
    authorised: asWork(tasks.filter((task) => !isRefused(task))),
    refused: [...refusedIds],
  };
}

/**
 * Work the editor's own save produced, authorised by that save rather than by an ask. Asking here
 * would run a host callback inside the editor's `afterChange`, where a throw rolls their save back —
 * and it would only pre-empt a refusal the worker reaches anyway, before it spends.
 */
export function authorisedByTheSave(tasks: readonly TaskInput[]): AuthorisedWork[] {
  return asWork(tasks);
}

/**
 * Work over a whole collection, standing on the host's `read` rule instead of an ask: the caller
 * must have obtained these ids through a read that named the reader, which nothing here can check.
 * Asking the `update` rule would cost one evaluation per document in the collection.
 */
export function authorisedByTheReadFilter(tasks: readonly TaskInput[]): AuthorisedWork[] {
  return asWork(tasks);
}

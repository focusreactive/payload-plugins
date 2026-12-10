import type { PayloadRequest } from "payload";

import {
  documentKeyText,
  type DocumentAddress,
} from "../../../core/domain/document-address/index.js";
import { TranslatorBug } from "../../../core/errors/index.js";
import type { RunHandle, TaskInput } from "../../modules/task-runner/types.js";
import type { Requester } from "../payload/RequestScope.shapes.js";

import { refusedDocuments } from "./refusedDocuments.js";

declare const workWasAskedAbout: unique symbol;
declare const handleWasAskedAbout: unique symbol;

/**
 * One locale of one document the rules were asked about. A runner reads the three fields and hands
 * the work back; what the request asked for and who asked travel with it where only the plugin reads
 * them, so a runner can neither widen a run nor leave it without an owner.
 *
 * @since 2.0.0
 */
export type AuthorisedWork = {
  readonly document: DocumentAddress;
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

const withAStringId = (document: DocumentAddress): DocumentAddress => {
  if (document.kind === "global") return document;
  return { ...document, id: String(document.id) };
};

const asWork = (tasks: readonly TaskInput[], requester: Requester | null): AuthorisedWork[] => {
  return tasks.map((task) => {
    const { document, sourceLng, targetLng, ...ask } = task;
    const work = { document: withAStringId(document), sourceLng, targetLng } as AuthorisedWork;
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
}): Promise<Split<AuthorisedWork, DocumentAddress>> {
  const { payload, user, requester, tasks } = query;
  const isRefused = await refusedDocuments(payload, user, tasks);

  const refused = new Map<string, DocumentAddress>();
  for (const task of tasks.filter(isRefused)) {
    refused.set(documentKeyText(task.document), task.document);
  }
  return {
    authorised: asWork(
      tasks.filter((task) => !isRefused(task)),
      requester
    ),
    refused: [...refused.values()],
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

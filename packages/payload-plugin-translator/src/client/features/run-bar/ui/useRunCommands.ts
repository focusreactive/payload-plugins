import { useState } from "react";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type BarState,
  type DocumentAddress,
  type RunScope,
  documentEnqueue,
  documentRunEnqueue,
  useCancelTranslations,
  useQueueDocumentTranslation,
  useRunDocumentTranslation,
} from "../../../entities/translation/index.js";
import { ApiRequestError } from "../../../shared/api/errors/ApiRequestError.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";
import type { RunCommand } from "./RunCommands.types.js";
import { useRefusal } from "./useRefusal.js";
import type { ReadStamp } from "./useRefusal.types.js";

const ANOTHER_STARTED = "Another translation of this document started first";
const NO_ANSWER = "No answer from the server — showing what it now reports";
const NOTHING_QUEUED = "The server queued nothing for this document.";
const NOT_UPDATABLE = "You may not change this document, so nothing was queued.";
const RUN_REFUSED =
  "The server did not run this translation: your rights or this document's runs changed since the panel last loaded.";
const CANCEL_REFUSED =
  "The server did not cancel this run: your rights or this document's runs changed since the panel last loaded.";

function refusalOf(command: RunCommand): string | null {
  if (command === "cancel") return CANCEL_REFUSED;
  if (command === "run-now" || command === "retry") return RUN_REFUSED;
  return null;
}

function readable(reason: unknown, command: RunCommand): unknown {
  if (!(reason instanceof ApiRequestError)) return reason;
  if (reason.reason === "network" || reason.reason === "timeout") return new Error(NO_ANSWER);
  const refusal = reason.status === 403 ? refusalOf(command) : null;
  if (refusal !== null) return new Error(refusal);
  const enqueues = command === "start" || command === "rebuild";
  if (reason.reason === "busy" && enqueues) return new Error(ANOTHER_STARTED);
  return reason;
}

function cancelRequestOf(document: DocumentAddress) {
  if (document.kind === "global") return { global: document.global };
  return { collection: document.collection, ids: [document.id] as [string] };
}

function runKeyOf(document: DocumentAddress): string {
  if (document.kind === "global") return `global:${document.global}`;
  return `${document.collection}:${document.id}`;
}

function keyOf(bar: BarState, document: DocumentAddress): string {
  const run = runKeyOf(document);
  if (bar.kind === "queued" || bar.kind === "translating") return `${run}:live:${bar.queuedAt}`;
  if (bar.kind === "failed") return `${run}:failed:${bar.queuedAt}`;
  if (bar.kind === "unread" || bar.kind === "loading") return `${run}:${bar.kind}`;
  return `${run}:idle`;
}

function nothingQueued(refused: readonly unknown[] = []): Error {
  return new Error(refused.length > 0 ? NOT_UPDATABLE : NOTHING_QUEUED);
}

export function useRunCommands(
  document: DocumentAddress,
  onStarted: () => void,
  bar: BarState,
  read: ReadStamp
) {
  const queue = useQueueDocumentTranslation();
  const run = useRunDocumentTranslation();
  const cancel = useCancelTranslations();
  const { error: raised, run: perform } = useActionError();
  const error = useRefusal({ error: raised, key: keyOf(bar, document), document, read });
  const [pending, setPending] = useState<RunCommand | null>(null);

  const command = (name: RunCommand, action: () => Promise<unknown>) => {
    if (pending !== null) return;
    setPending(name);
    perform(async () => {
      try {
        await action();
      } catch (reason) {
        throw readable(reason, name);
      } finally {
        setPending(null);
      }
    });
  };

  const enqueue = (name: RunCommand, body: Parameters<typeof queue.mutateAsync>[0]) => {
    command(name, async () => {
      const answer = await queue.mutateAsync(body);
      if (answer.queued === 0) throw nothingQueued(answer.refused);
      onStarted();
    });
  };

  return {
    pending,
    error,
    start: (scopes: readonly (readonly [LocaleCode, RunScope])[]) => {
      enqueue("start", documentRunEnqueue({ document, scopes }));
    },
    rebuild: (targets: readonly LocaleCode[]) => {
      enqueue("rebuild", documentEnqueue({ document, targets, scope: { kind: "anew" } }));
    },
    runNow: () => command("run-now", () => run.mutateAsync({ document })),
    retry: () => command("retry", () => run.mutateAsync({ document })),
    cancel: () =>
      command("cancel", async () => {
        const { refused } = await cancel.mutateAsync(cancelRequestOf(document));
        if (refused.length > 0) throw new Error(CANCEL_REFUSED);
      }),
  };
}

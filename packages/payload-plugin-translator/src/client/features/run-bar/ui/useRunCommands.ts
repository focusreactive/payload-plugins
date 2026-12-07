import { useState } from "react";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import {
  type DocumentAddress,
  type RunScope,
  documentRunEnqueue,
  useCancelTranslations,
  useQueueDocumentTranslation,
  useRunDocumentTranslation,
} from "../../../entities/translation/index.js";
import { ApiRequestError } from "../../../shared/api/errors/ApiRequestError.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";
import type { RunCommand } from "./RunCommands.types.js";

const ANOTHER_STARTED = "Another translation of this document started first";
const NO_ANSWER = "No answer from the server — showing what it now reports";
const NOTHING_QUEUED = "The server queued nothing for this document.";

function readable(reason: unknown, command: RunCommand): unknown {
  if (!(reason instanceof ApiRequestError)) return reason;
  if (reason.reason === "network" || reason.reason === "timeout") return new Error(NO_ANSWER);
  if (reason.reason === "busy" && command === "start") return new Error(ANOTHER_STARTED);
  return reason;
}

export function useRunCommands(document: DocumentAddress, onStarted: () => void) {
  const queue = useQueueDocumentTranslation();
  const run = useRunDocumentTranslation();
  const cancel = useCancelTranslations();
  const { error, run: perform } = useActionError();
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

  return {
    pending,
    error,
    start: (scopes: readonly (readonly [LocaleCode, RunScope])[]) => {
      command("start", async () => {
        const answer = await queue.mutateAsync(documentRunEnqueue({ document, scopes }));
        if (answer.queued === 0) throw new Error(NOTHING_QUEUED);
        onStarted();
      });
    },
    runNow: () => command("run-now", () => run.mutateAsync({ document })),
    retry: () => command("retry", () => run.mutateAsync({ document })),
    cancel: () =>
      command("cancel", () =>
        cancel.mutateAsync({ collection: document.collection, ids: [document.id] })
      ),
  };
}

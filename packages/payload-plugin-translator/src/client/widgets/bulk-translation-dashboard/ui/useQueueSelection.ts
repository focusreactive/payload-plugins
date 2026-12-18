"use client";

import { useState } from "react";

import type { EnqueueListRequest } from "../../../../types/wire/ActionBodies";
import type { DocumentId } from "../../../../types/wire/primitives";
import { useQueueListTranslation } from "../../../entities/translation/index";
import { useActionError } from "../../../shared/lib/utils/react/useActionError";
import { queuedDocuments } from "../model/queuedDocuments";

type EnqueueBody = Omit<EnqueueListRequest, "publish_on_translation">;

const NONE_QUEUED: ReadonlySet<DocumentId> = new Set();

export function useQueueSelection(toSend: readonly DocumentId[]) {
  const queue = useQueueListTranslation();
  const { error, run } = useActionError();
  const [notQueued, setNotQueued] = useState(0);
  const [queued, setQueued] = useState<ReadonlySet<DocumentId>>(NONE_QUEUED);
  const [upToDate, setUpToDate] = useState({ count: 0, queued: 0, notQueued: 0 });

  const send = (body: EnqueueBody) => {
    setNotQueued(0);
    setUpToDate({ count: 0, queued: 0, notQueued: 0 });
    run(async () => {
      const answer = await queue.mutateAsync(body);
      const left = queuedDocuments(toSend, answer);
      setQueued(new Set(left.queued));
      setNotQueued(left.notQueued);
      setUpToDate({
        count: answer.up_to_date?.length ?? 0,
        queued: answer.queued,
        notQueued: left.notQueued,
      });
    });
  };

  return { error, pending: queue.isPending, notQueued, queued, upToDate, send };
}

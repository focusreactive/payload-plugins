"use client";

import { useState } from "react";

import type { EnqueueListRequest } from "../../../../types/wire/ActionBodies.js";
import type { DocumentId } from "../../../../types/wire/primitives.js";
import { useQueueListTranslation } from "../../../entities/translation/index.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";
import { queuedDocuments } from "../model/queuedDocuments.js";

type EnqueueBody = Omit<EnqueueListRequest, "publish_on_translation">;

type QueueSelection = {
  sent: readonly DocumentId[];
  leave: (ids: readonly DocumentId[]) => void;
  onAllQueued: () => void;
};

export function useQueueSelection({ sent, leave, onAllQueued }: QueueSelection) {
  const queue = useQueueListTranslation();
  const { error, run } = useActionError();
  const [notQueued, setNotQueued] = useState(0);
  const [upToDate, setUpToDate] = useState({ count: 0, queued: 0, notQueued: 0 });

  const send = (body: EnqueueBody) => {
    setNotQueued(0);
    setUpToDate({ count: 0, queued: 0, notQueued: 0 });
    run(async () => {
      const answer = await queue.mutateAsync(body);
      const left = queuedDocuments(sent, answer);
      leave(left.queued);
      setNotQueued(left.notQueued);
      const upToDateCount = answer.up_to_date?.length ?? 0;
      setUpToDate({ count: upToDateCount, queued: answer.queued, notQueued: left.notQueued });
      if (left.notQueued === 0 && upToDateCount === 0) onAllQueued();
    });
  };

  return { error, pending: queue.isPending, notQueued, upToDate, send };
}

"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";

import type { CollectionRuns } from "../../../entities/translation/index";
import { ReasonedIconButton } from "../../../shared/ui/ReasonedIconButton/index";
import type { CollectionWords } from "../model/CollectionWords.types";
import { CancelViewStep } from "./CancelViewStep";
import { useCancelWithToast } from "./useCancelWithToast";

type CancelQueuedProps = {
  collection: string;
  words: CollectionWords;
  live: Pick<UseQueryResult<CollectionRuns>, "data" | "isError" | "refetch">;
};

export function CancelQueued({ collection, words, live }: CancelQueuedProps) {
  const [open, setOpen] = useState(false);
  const cancel = useCancelWithToast(collection);

  const liveCount = live.data?.liveIds.size ?? 0;
  const reason = cancel.busy ? "Cancelling…" : null;

  return (
    <>
      {liveCount > 0 && (
        <ReasonedIconButton
          icon="close"
          label={reason ?? `Cancel queued and running (${liveCount})`}
          reason={reason}
          busy={cancel.busy}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
        />
      )}
      <CancelViewStep
        collection={collection}
        words={words}
        live={live}
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={(ids) => {
          setOpen(false);
          cancel.stop(ids);
        }}
      />
    </>
  );
}

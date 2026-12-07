"use client";

import { useSelection } from "@payloadcms/ui";
import { SelectAllStatus } from "@payloadcms/ui/providers/Selection";
import type { UseQueryResult } from "@tanstack/react-query";
import { useId, useState } from "react";

import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId } from "../../../../types/wire/primitives.js";
import {
  liveDocumentsOf,
  useCancelTranslations,
  useCollectionLiveDocuments,
} from "../../../entities/translation/index.js";
import { plural } from "../../../shared/lib/text/plural.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";
import Button from "../../../shared/ui/Button/index.js";
import { CancelViewStep } from "./CancelViewStep.js";

import styles from "./styles.module.scss";

type CancelQueuedProps = {
  collection: string;
  list: Pick<UseQueryResult<ListTranslationState>, "data" | "isPending" | "isError">;
};

type ButtonScope = {
  pending: boolean;
  someRowsTicked: boolean;
  list: CancelQueuedProps["list"];
  tickedLive: readonly DocumentId[];
};

function refusalOf({ pending, someRowsTicked, list, tickedLive }: ButtonScope): string | null {
  if (pending) return "Cancelling…";
  if (!someRowsTicked) return null;
  if (list.isPending) return "Checking the ticked documents…";
  if (list.isError && !list.data) return "Couldn’t read the ticked documents’ state.";
  if (tickedLive.length === 0) return "None of the ticked documents has a queued or running run.";
  return null;
}

function LiveReadFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <span role="alert" className={styles.error}>
      Couldn’t check for queued runs.{" "}
      <button type="button" className={styles.link} onClick={onRetry}>
        Try again
      </button>
    </span>
  );
}

function CancelProblem({ error, refused }: { error: Error | null; refused: number }) {
  if (error) {
    return (
      <span role="alert" className={styles.error}>
        {error.message}
      </span>
    );
  }
  if (refused === 0) return null;
  return (
    <span role="status" className={styles.error}>
      {plural(refused, "document", "documents")} not stopped: you may not cancel runs another user
      queued.
    </span>
  );
}

export function CancelQueued({ collection, list }: CancelQueuedProps) {
  const live = useCollectionLiveDocuments(collection);
  const selection = useSelection();
  const [open, setOpen] = useState(false);
  const cancel = useCancelTranslations();
  const { error, run } = useActionError();
  const reasonId = useId();

  if (live.isError && !live.data) return <LiveReadFailed onRetry={() => void live.refetch()} />;
  const hidden = !live.data || live.data.size === 0;

  const stop = (ids: readonly DocumentId[]) => {
    const [first, ...rest] = ids;
    if (first !== undefined) run(() => cancel.mutateAsync({ collection, ids: [first, ...rest] }));
  };
  const someRowsTicked =
    selection.count > 0 && selection.selectAll !== SelectAllStatus.AllAvailable;
  const pageLive = liveDocumentsOf(list.data);
  const tickedLive = selection.selectedIDs.map(String).filter((id) => pageLive.has(id));
  const reason = refusalOf({ pending: cancel.isPending, someRowsTicked, list, tickedLive });

  return (
    <>
      {!hidden && <CancelProblem error={error} refused={cancel.data?.refused.length ?? 0} />}
      {!hidden && reason !== null && (
        <span id={reasonId} className={styles.hidden}>
          {reason}
        </span>
      )}
      {!hidden && (
        <Button
          type="button"
          $variant="outlined-light"
          aria-disabled={reason !== null}
          aria-busy={cancel.isPending}
          aria-describedby={reason === null ? undefined : reasonId}
          aria-haspopup={someRowsTicked ? undefined : "dialog"}
          aria-expanded={someRowsTicked ? undefined : open}
          onClick={() => {
            if (reason !== null) return;
            if (someRowsTicked) stop(tickedLive);
            else setOpen(true);
          }}
        >
          {someRowsTicked && tickedLive.length > 0
            ? `Cancel ${tickedLive.length} queued`
            : "Cancel queued"}
        </Button>
      )}
      <CancelViewStep
        collection={collection}
        live={live}
        open={open}
        onClose={() => setOpen(false)}
        onConfirm={(ids) => {
          setOpen(false);
          stop(ids);
        }}
      />
    </>
  );
}

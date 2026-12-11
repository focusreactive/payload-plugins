"use client";

import { useSelection } from "@payloadcms/ui";
import { SelectAllStatus } from "@payloadcms/ui/providers/Selection";
import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";

import type { ListTranslationState } from "../../../../types/wire/ListTranslationState.js";
import type { DocumentId } from "../../../../types/wire/primitives.js";
import {
  liveDocumentsOf,
  useCancelTranslations,
  useCollectionLiveDocuments,
} from "../../../entities/translation/index.js";
import { plural } from "../../../shared/lib/text/plural.js";
import { useActionError } from "../../../shared/lib/utils/react/useActionError.js";
import { ReasonedButton } from "../../../shared/ui/ReasonedButton/index.js";
import type { CollectionWords } from "../model/CollectionWords.types.js";
import { CancelViewStep } from "./CancelViewStep.js";

import styles from "./styles.module.scss";

type CancelQueuedProps = {
  collection: string;
  words: CollectionWords;
  list: Pick<UseQueryResult<ListTranslationState>, "data" | "isPending" | "isError">;
};

type CancelTarget =
  | { state: "view" }
  | { state: "checking" }
  | { state: "unread" }
  | { state: "ticked"; live: readonly DocumentId[] };

const VIEW: CancelTarget = { state: "view" };

function cancelTargetOf(
  someRowsTicked: boolean,
  list: CancelQueuedProps["list"],
  ticked: readonly DocumentId[]
): CancelTarget {
  if (!someRowsTicked) return VIEW;
  if (list.data) {
    const live = liveDocumentsOf(list.data);
    return { state: "ticked", live: ticked.filter((id) => live.has(id)) };
  }
  return list.isError ? { state: "unread" } : { state: "checking" };
}

function refusalOf(pending: boolean, target: CancelTarget): string | null {
  if (pending) return "Cancelling…";
  if (target.state === "view") return null;
  if (target.state === "checking") return "Checking the ticked documents…";
  if (target.state === "unread") return "Couldn’t read the ticked documents’ state.";
  if (target.live.length === 0) return "None of the ticked documents has a queued or running run.";
  return null;
}

function cancelLabelOf(target: CancelTarget): string {
  if (target.state !== "ticked" || target.live.length === 0) return "Cancel queued";
  return `Cancel ${target.live.length} queued`;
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

export function CancelQueued({ collection, words, list }: CancelQueuedProps) {
  const live = useCollectionLiveDocuments(collection);
  const selection = useSelection();
  const [open, setOpen] = useState(false);
  const cancel = useCancelTranslations();
  const { error, run } = useActionError();

  if (live.isError && !live.data)
    return (
      <LiveReadFailed
        onRetry={() => {
          void live.refetch();
        }}
      />
    );
  const hidden = !live.data || live.data.size === 0;

  const stop = (ids: readonly DocumentId[]) => {
    const [first, ...rest] = ids;
    if (first !== undefined) run(() => cancel.mutateAsync({ collection, ids: [first, ...rest] }));
  };
  const someRowsTicked =
    selection.count > 0 && selection.selectAll !== SelectAllStatus.AllAvailable;
  const target = cancelTargetOf(someRowsTicked, list, selection.selectedIDs.map(String));
  const viewing = target.state === "view";

  return (
    <>
      {!hidden && <CancelProblem error={error} refused={cancel.data?.refused.length ?? 0} />}
      {!hidden && (
        <ReasonedButton
          $variant="outlined-light"
          reason={refusalOf(cancel.isPending, target)}
          busy={cancel.isPending}
          aria-haspopup={viewing ? "dialog" : undefined}
          aria-expanded={viewing ? open : undefined}
          onClick={() => {
            if (target.state === "view") setOpen(true);
            else if (target.state === "ticked") stop(target.live);
          }}
        >
          {cancelLabelOf(target)}
        </ReasonedButton>
      )}
      <CancelViewStep
        collection={collection}
        words={words}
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

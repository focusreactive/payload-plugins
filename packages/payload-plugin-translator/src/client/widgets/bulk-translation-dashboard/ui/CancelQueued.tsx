"use client";

import { useSelection } from "@payloadcms/ui";
import { SelectAllStatus } from "@payloadcms/ui/providers/Selection";
import type { UseQueryResult } from "@tanstack/react-query";
import { useState } from "react";

import type { ListTranslationState } from "../../../../types/wire/ListTranslationState";
import type { DocumentId } from "../../../../types/wire/primitives";
import { type CollectionRuns, liveDocumentsOf } from "../../../entities/translation/index";
import { ReasonedIconButton } from "../../../shared/ui/ReasonedIconButton/index";
import type { CollectionWords } from "../model/CollectionWords.types";
import { CancelViewStep } from "./CancelViewStep";
import { useCancelWithToast } from "./useCancelWithToast";

type CancelQueuedProps = {
  collection: string;
  words: CollectionWords;
  live: Pick<UseQueryResult<CollectionRuns>, "data" | "isError" | "refetch">;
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

function cancelLabelOf(reason: string | null, target: CancelTarget, liveCount: number): string {
  if (reason !== null) return reason;
  if (target.state === "ticked") return `Cancel ${target.live.length} ticked`;
  return `Cancel queued and running (${liveCount})`;
}

export function CancelQueued({ collection, words, list, live }: CancelQueuedProps) {
  const selection = useSelection();
  const [open, setOpen] = useState(false);
  const cancel = useCancelWithToast(collection);

  const liveCount = live.data?.liveIds.size ?? 0;

  const someRowsTicked =
    selection.count > 0 && selection.selectAll !== SelectAllStatus.AllAvailable;
  const target = cancelTargetOf(someRowsTicked, list, selection.selectedIDs.map(String));
  const viewing = target.state === "view";
  const reason = refusalOf(cancel.busy, target);
  const label = cancelLabelOf(reason, target, liveCount);

  return (
    <>
      {liveCount > 0 && (
        <ReasonedIconButton
          icon="close"
          label={label}
          reason={reason}
          busy={cancel.busy}
          aria-haspopup={viewing ? "dialog" : undefined}
          aria-expanded={viewing ? open : undefined}
          onClick={() => {
            if (target.state === "view") setOpen(true);
            else if (target.state === "ticked") cancel.stop(target.live);
          }}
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

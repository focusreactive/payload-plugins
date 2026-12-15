"use client";

import { useLocale } from "@payloadcms/ui";
import type { UseQueryResult } from "@tanstack/react-query";
import { useId } from "react";

import type { DocumentId } from "../../../../types/wire/primitives.js";
import { narrowedTo, useMatchingDocuments } from "../../../entities/collection-documents/index.js";
import type { CollectionRuns } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { useListView } from "../../../shared/lib/payload/hooks/useListView.js";
import { plural } from "../../../shared/lib/text/plural.js";
import SideDrawer from "../../../shared/ui/SideDrawer/index.js";
import type { CollectionWords } from "../model/CollectionWords.types.js";
import { CancelViewBody } from "./CancelViewBody.js";
import type { CancelViewWords } from "./CancelViewWords.types.js";

function wordsFor(noun: string): CancelViewWords {
  return {
    heading: `Cancel queued runs in ${noun}`,
    wayTitle: "Stop what this view has queued",
    countLabel: (count) => {
      if (count === undefined) return "Counting";
      if (count === 0) return "Nothing queued or running in this view";
      return `${plural(count, "run", "runs")}, queued or running, in this view of ${noun}`;
    },
    note: "A locale already being translated finishes.",
    confirmLabel: (count) => `Stop ${plural(count, "run", "runs")}`,
  };
}

type CancelViewStepProps = {
  collection: string;
  words: CollectionWords;
  live: Pick<UseQueryResult<CollectionRuns>, "data" | "isError" | "refetch">;
  open: boolean;
  onClose: () => void;
  onConfirm: (ids: readonly DocumentId[]) => void;
};

export function CancelViewStep({
  collection,
  words,
  live,
  open,
  onClose,
  onConfirm,
}: CancelViewStepProps) {
  const { query } = useListView();
  const { code: locale } = useLocale();
  const { maxDocumentsPerRequest } = useTranslateKitConfig();
  const headingId = useId();
  const liveIds = live.data?.liveIds;
  const viewRead = useMatchingDocuments(
    collection,
    narrowedTo({ ...query, locale }, liveIds ?? new Set()),
    open && liveIds !== undefined && liveIds.size > 0
  );
  const total = viewRead.data?.total;
  const viewLive = liveIds?.size === 0 ? [] : viewRead.data?.docs?.map(({ id }) => id);
  const refusal =
    viewRead.data?.docs === null
      ? `${total} runs are queued or running in this view; a cancel takes at most ${maxDocumentsPerRequest} at a time — narrow the filter.`
      : null;
  return (
    <SideDrawer open={open} onClose={onClose} labelledBy={headingId}>
      <CancelViewBody
        headingId={headingId}
        words={wordsFor(words.plural)}
        count={viewLive?.length}
        isError={viewRead.isError || live.isError}
        refusal={refusal}
        onRetry={() => {
          void viewRead.refetch();
          void live.refetch();
        }}
        onContinue={() => onConfirm(viewLive ?? [])}
        onClose={onClose}
      />
    </SideDrawer>
  );
}

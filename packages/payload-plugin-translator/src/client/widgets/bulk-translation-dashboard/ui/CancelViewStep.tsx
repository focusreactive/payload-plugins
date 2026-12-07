"use client";

import type { UseQueryResult } from "@tanstack/react-query";
import { useId } from "react";

import type { DocumentId } from "../../../../types/wire/primitives.js";
import { useListView } from "../../../shared/lib/payload/hooks/useListView.js";
import { plural } from "../../../shared/lib/text/plural.js";
import SideDrawer from "../../../shared/ui/SideDrawer/index.js";
import { NothingSelected } from "./NothingSelected.js";
import type { NothingSelectedWords } from "./NothingSelected.types.js";
import { useViewIds } from "./useViewIds.js";

function wordsFor(collection: string): NothingSelectedWords {
  return {
    heading: `Cancel queued runs in ${collection}`,
    wayTitle: "Stop what this view has queued",
    countLabel: (count) => {
      if (count === undefined) return "Counting";
      if (count === 0) return "Nothing queued or running in this view";
      return `${plural(count, "run", "runs")}, queued or running, in this view of ${collection}`;
    },
    note: "A locale already being translated finishes.",
    confirmLabel: (count) => `Stop ${plural(count, "run", "runs")}`,
  };
}

type CancelViewStepProps = {
  collection: string;
  live: Pick<UseQueryResult<ReadonlySet<DocumentId>>, "data" | "isError" | "refetch">;
  open: boolean;
  onClose: () => void;
  onConfirm: (ids: readonly DocumentId[]) => void;
};

export function CancelViewStep({
  collection,
  live,
  open,
  onClose,
  onConfirm,
}: CancelViewStepProps) {
  const view = useListView();
  const viewIds = useViewIds(collection, view.where, open);
  const headingId = useId();
  const viewLive = viewIds.data?.filter((id) => live.data?.has(id));
  return (
    <SideDrawer open={open} onClose={onClose} labelledBy={headingId}>
      <NothingSelected
        headingId={headingId}
        words={wordsFor(collection)}
        count={viewLive?.length}
        isError={viewIds.isError || live.isError}
        onRetry={() => {
          void viewIds.refetch();
          void live.refetch();
        }}
        onContinue={() => onConfirm(viewLive ?? [])}
        onClose={onClose}
      />
    </SideDrawer>
  );
}

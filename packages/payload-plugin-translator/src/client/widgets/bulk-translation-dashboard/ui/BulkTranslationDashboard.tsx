"use client";

import { useSelection } from "@payloadcms/ui";
import { SelectAllStatus } from "@payloadcms/ui/providers/Selection";
import { useId, useMemo, useState } from "react";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import { useListTranslationState } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { useListView } from "../../../shared/lib/payload/hooks/useListView.js";
import Button from "../../../shared/ui/Button/index.js";
import SideDrawer from "../../../shared/ui/SideDrawer/index.js";
import { CancelQueued } from "./CancelQueued.js";
import { CollectionPanel } from "./CollectionPanel.js";
import { NothingSelected, ViewCountError } from "./NothingSelected.js";
import type { NothingSelectedWords } from "./NothingSelected.types.js";
import { useViewIds } from "./useViewIds.js";

import styles from "./styles.module.scss";

type BulkTranslationDashboardProps = {
  collection: string;
  /** The host's locales, source and targets alike. */
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
};

type Stage = "closed" | "nothing-selected" | "selection" | "whole-view";

function translateWords(collection: string): NothingSelectedWords {
  return {
    heading: `Translate ${collection}`,
    wayTitle: "Take everything this view shows",
    countLabel: (count) => `${count ?? "Counting"} ${collection}`,
    note: "Locales and options are chosen on the next step.",
    confirmLabel: (count) => `Continue with all ${count}`,
  };
}

export default function BulkTranslationDashboard({
  collection,
  locales,
  defaultLocale,
}: BulkTranslationDashboardProps) {
  const { abilities } = useTranslateKitConfig();
  const selection = useSelection();
  const view = useListView();
  const pageIds = useMemo(() => view.rows.map(({ id }) => id), [view.rows]);
  const list = useListTranslationState({ collection, ids: pageIds });

  const [stage, setStage] = useState<Stage>("closed");
  const viewIds = useViewIds(
    collection,
    view.where,
    stage === "nothing-selected" || stage === "whole-view"
  );
  const headingId = useId();
  const close = () => setStage("closed");

  if (!abilities.translate && !abilities.cancel) return null;

  const allAvailable = selection.selectAll === SelectAllStatus.AllAvailable;
  const open = () => {
    if (allAvailable) setStage("whole-view");
    else setStage(selection.count === 0 ? "nothing-selected" : "selection");
  };
  const viewFailed = stage === "whole-view" && viewIds.isError && !viewIds.data;
  const selectedIds = selection.selectedIDs.map(String);

  return (
    <div className={styles.toolbar}>
      {abilities.cancel && <CancelQueued collection={collection} list={list} />}
      {abilities.translate && (
        <Button
          type="button"
          $variant="filled"
          aria-haspopup="dialog"
          aria-expanded={stage !== "closed"}
          onClick={open}
        >
          {selection.count > 0 ? `Translate · ${selection.count}` : "Translate"}
        </Button>
      )}
      <SideDrawer open={stage !== "closed"} onClose={close} labelledBy={headingId}>
        {stage === "nothing-selected" && (
          <NothingSelected
            headingId={headingId}
            words={translateWords(collection)}
            count={viewIds.data?.length}
            isError={viewIds.isError}
            onRetry={() => void viewIds.refetch()}
            onContinue={() => setStage("whole-view")}
            onClose={close}
          />
        )}
        {viewFailed && (
          <div className={styles.body}>
            <h2 id={headingId} className={styles.heading}>
              Translate {collection}
            </h2>
            <ViewCountError onRetry={() => void viewIds.refetch()} />
          </div>
        )}
        {(stage === "selection" || (stage === "whole-view" && !viewFailed)) && (
          <CollectionPanel
            headingId={headingId}
            collection={collection}
            locales={locales}
            defaultLocale={defaultLocale}
            documents={stage === "selection" ? selectedIds : viewIds.data}
            rows={stage === "selection" ? view.rows : []}
            list={list.data}
            onDone={close}
            onClose={close}
          />
        )}
      </SideDrawer>
    </div>
  );
}

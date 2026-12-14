"use client";

import { useListQuery } from "@payloadcms/ui";
import { useId, useMemo, useRef, useState } from "react";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import { useBulkSelection } from "../../../entities/bulk-selection/index.js";
import { type LocaleChoice, useListTranslationState } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { useListView } from "../../../shared/lib/payload/hooks/useListView.js";
import SideDrawer from "../../../shared/ui/SideDrawer/index.js";
import type { CollectionLabels } from "../model/CollectionWords.types.js";
import { collectionWords } from "../model/collectionWords.js";
import { CancelQueued } from "./CancelQueued.js";
import { CollectionPanel } from "./CollectionPanel.js";
import { PanelToggle } from "./PanelToggle.js";
import { useFollowEditorTicks } from "./useFollowEditorTicks.js";
import { useFreezeView } from "./useFreezeView.js";

import styles from "./styles.module.scss";

type BulkPanelHostProps = {
  collection: string;
  labels: CollectionLabels;
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
};

type PanelMode = "closed" | "open" | "tucked";

export function BulkPanelHost({ collection, labels, locales, defaultLocale }: BulkPanelHostProps) {
  const { abilities } = useTranslateKitConfig();
  const { isGroupingBy } = useListQuery();
  const freeze = useFreezeView(collection);
  useFollowEditorTicks({ collection, enabled: !isGroupingBy, freeze });
  const view = useListView();
  const pageIds = useMemo(() => view.rows.map(({ id }) => id), [view.rows]);
  const list = useListTranslationState({ collection, ids: pageIds });
  const count = useBulkSelection(collection).data?.length ?? 0;

  const [mode, setMode] = useState<PanelMode>("closed");
  const toggle = useRef<HTMLButtonElement>(null);
  const headingId = useId();
  const words = collectionWords(labels);
  const close = () => {
    setMode("closed");
    toggle.current?.focus();
  };

  if (!abilities.translate && !abilities.cancel) return null;

  return (
    <div className={styles.toolbar}>
      {abilities.cancel && <CancelQueued collection={collection} words={words} list={list} />}
      {abilities.translate && (
        <PanelToggle
          ref={toggle}
          count={count}
          expanded={mode !== "closed"}
          onToggle={() => (mode === "closed" ? setMode("open") : close())}
        />
      )}
      <SideDrawer
        open={mode !== "closed"}
        onClose={close}
        labelledBy={headingId}
        variant="side"
        tucked={mode === "tucked"}
        onTuck={() => setMode("tucked")}
        onRestore={() => setMode("open")}
        restoreLabel={`Show · ${count} selected`}
        toggle={toggle}
      >
        <CollectionPanel
          headingId={headingId}
          collection={collection}
          words={words}
          locales={locales}
          defaultLocale={defaultLocale}
          freeze={freeze}
          onAside={() => setMode("tucked")}
          onDone={close}
          onClose={close}
        />
      </SideDrawer>
    </div>
  );
}

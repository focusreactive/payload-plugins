"use client";

import { useListQuery } from "@payloadcms/ui";
import { useId, useMemo, useRef, useState } from "react";

import type { LocaleCode } from "../../../../types/wire/primitives";
import { useBulkSelection } from "../../../entities/bulk-selection/index";
import { type LocaleChoice, useListTranslationState } from "../../../entities/translation/index";
import { useTranslateKitConfig } from "../../../shared/config/index";
import { useListView } from "../../../shared/lib/payload/hooks/useListView";
import SideDrawer from "../../../shared/ui/SideDrawer/index";
import type { CollectionLabels } from "../model/CollectionWords.types";
import { collectionWords } from "../model/collectionWords";
import { CollectionPanel } from "./CollectionPanel";
import { PanelToggle } from "./PanelToggle";
import { RunStatusStrip } from "./RunStatusStrip";
import { useFollowEditorTicks } from "./useFollowEditorTicks";
import { useFreezeView } from "./useFreezeView";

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
      <RunStatusStrip collection={collection} words={words} list={list}>
        {abilities.translate && (
          <PanelToggle
            ref={toggle}
            count={count}
            expanded={mode !== "closed"}
            onToggle={() => (mode === "closed" ? setMode("open") : close())}
          />
        )}
      </RunStatusStrip>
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

"use client";

import type { ReactNode } from "react";

import type { LocaleRow } from "../../../entities/translation/index.js";
import { type LocaleActionsState, menuItemsOf } from "../../../features/locale-actions/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { MoreMenu } from "../../../shared/ui/MoreMenu/index.js";

type TreeMenuOf = {
  row: LocaleRow;
  label: string;
  sourceLabel: string;
  startBlocked: boolean;
  actions: LocaleActionsState;
};

export function useTreeMenu({
  row,
  label,
  sourceLabel,
  startBlocked,
  actions,
}: TreeMenuOf): ReactNode {
  const { abilities } = useTranslateKitConfig();
  const items = menuItemsOf({
    row,
    abilities,
    sourceLabel,
    askRebuild: actions.askRebuild,
    keep: actions.commands.keep,
  });
  if (items.length === 0) return undefined;
  const disabled = startBlocked || actions.commands.pending;
  if (!abilities.translate) {
    return (
      <MoreMenu
        trigger="more"
        label={`More actions for ${label}`}
        disabled={disabled}
        items={items}
      />
    );
  }
  return (
    <MoreMenu
      trigger="arrow"
      label={`Other ways to translate ${label}`}
      disabled={disabled}
      items={items}
    />
  );
}

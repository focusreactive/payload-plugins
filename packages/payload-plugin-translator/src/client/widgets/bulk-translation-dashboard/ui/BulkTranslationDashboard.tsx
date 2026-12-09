"use client";

import { useListDrawerContext } from "@payloadcms/ui";

import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { LocaleChoice } from "../../../entities/translation/index.js";
import type { CollectionLabels } from "../model/CollectionWords.types.js";
import { BulkPanelHost } from "./BulkPanelHost.js";

type BulkTranslationDashboardProps = {
  collection: string;
  labels: CollectionLabels;
  locales: readonly LocaleChoice[];
  defaultLocale: LocaleCode | undefined;
};

export default function BulkTranslationDashboard(props: BulkTranslationDashboardProps) {
  const { isInDrawer: isPickerList } = useListDrawerContext();
  if (isPickerList) return null;
  return <BulkPanelHost key={props.collection} {...props} />;
}

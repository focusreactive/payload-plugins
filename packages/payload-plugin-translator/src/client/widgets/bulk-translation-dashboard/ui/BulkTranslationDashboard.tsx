"use client";

import { useListDrawerContext } from "@payloadcms/ui";

import type { LocaleCode } from "../../../../types/wire/primitives";
import type { LocaleChoice } from "../../../entities/translation/index";
import type { CollectionLabels } from "../model/CollectionWords.types";
import { BulkPanelHost } from "./BulkPanelHost";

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

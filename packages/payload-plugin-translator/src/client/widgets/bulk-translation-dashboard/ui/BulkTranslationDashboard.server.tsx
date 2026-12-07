import type { BeforeListTableServerProps } from "payload";

import type { TargetSelectionMode } from "../../../../types/TargetSelection.js";
import { hasDraftsEnabled } from "payload/shared";
import { resolveAutoTranslateSummary } from "../../../entities/translation/model/autoTranslateSummary.js";

import BulkTranslationDashboard from "./BulkTranslationDashboard.js";

type BulkTranslationDashboardServerProps = BeforeListTableServerProps & {
  targetSelection: TargetSelectionMode;
};

const BulkTranslationDashboardServer = (props: BulkTranslationDashboardServerProps) => {
  if (!props.collectionSlug) return null;

  const collection = props.payload.collections[props.collectionSlug]?.config;
  const hasDrafts = collection ? hasDraftsEnabled(collection) : false;
  const autoTranslate = resolveAutoTranslateSummary(
    collection,
    props.payload.config.localization ? props.payload.config.localization.defaultLocale : undefined
  );

  return (
    <BulkTranslationDashboard
      hasDrafts={hasDrafts}
      autoTranslate={autoTranslate}
      targetSelection={props.targetSelection}
    />
  );
};

export default BulkTranslationDashboardServer;

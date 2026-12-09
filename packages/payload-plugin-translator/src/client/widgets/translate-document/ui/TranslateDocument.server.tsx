import type { BeforeDocumentControlsServerProps, CollectionConfig } from "payload";

import type { TargetSelectionMode } from "../../../../types/TargetSelection.js";
import { hasDraftsEnabled } from "payload/shared";
import { resolveAutoTranslateSummary } from "../../../entities/translation/model/autoTranslateSummary.js";

import TranslateDocument from "./TranslateDocument.js";

type TranslateDocumentServerProps = BeforeDocumentControlsServerProps & {
  collection: CollectionConfig;
  targetSelection: TargetSelectionMode;
};

function TranslateDocumentServer(props: TranslateDocumentServerProps) {
  if (!props.id) return null;

  const hasDrafts = hasDraftsEnabled(props.collection);
  const autoTranslate = resolveAutoTranslateSummary(
    props.collection,
    props.payload.config.localization ? props.payload.config.localization.defaultLocale : undefined
  );

  return (
    <TranslateDocument
      hasDrafts={hasDrafts}
      autoTranslate={autoTranslate}
      targetSelection={props.targetSelection}
    />
  );
}

export default TranslateDocumentServer;

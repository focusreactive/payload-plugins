"use client";

import { toast, useAuth, useLocale, useSelection } from "@payloadcms/ui";
import { SelectAllStatus } from "@payloadcms/ui/providers/Selection";
import { useEffect, useMemo } from "react";

import {
  AutoTranslateMarker,
  deriveCollectionPanelStatus,
  TranslationsApi,
} from "../../../entities/translation/index.js";
import type { AutoTranslateSummary } from "../../../entities/translation/model/autoTranslateSummary.js";
import type { TargetSelectionMode } from "../../../../types/TargetSelection.js";
import {
  CollectionTranslationForm,
  FORM_FIELDS,
} from "../../../features/collection-translation-form/index.js";
import type { FormValues } from "../../../features/collection-translation-form/index.js";
import { CollectionTranslationFormModel } from "../../../features/collection-translation-form/index.client.js";
import CollectionTranslationPopup from "../../../features/collection-translation-popup/index.js";
import { CollectionTranslationProgress } from "../../../features/collection-translation-progress/index.js";
import { handleFormError } from "../../../shared/lib/forms/handle-form-error.js";
import { useCollectionDashboardUrlParams } from "../../../shared/lib/payload/hooks/useCollectionDashboardUrlParams.js";

import styles from "./styles.module.scss";

type BulkTranslationDashboardProps = {
  hasDrafts: boolean;
  autoTranslate: AutoTranslateSummary | null;
  targetSelection: TargetSelectionMode;
};

const REFUSED = "Nothing was queued: you may not edit every selected document.";

function reportShortfall(documents: number, selected: number) {
  if (documents === 0) {
    toast.error("Nothing was queued: you may not edit any of the selected documents.");
  } else if (documents < selected) {
    toast.warning(
      `Queued ${documents} of ${selected} selected ${selected === 1 ? "document" : "documents"}: you may not edit the other ${selected - documents}.`
    );
  }
}

function BulkTranslationPanel({
  hasDrafts,
  autoTranslate,
  targetSelection,
}: BulkTranslationDashboardProps) {
  const locale = useLocale();
  const { collection } = useCollectionDashboardUrlParams();
  const documentsSelection = useSelection();

  const queueTranslationApi = TranslationsApi.useQueueDocumentTranslation();
  const collectionTranslationApi = TranslationsApi.useCollectionTranslationStatus({ collection });

  useEffect(() => {
    if (collectionTranslationApi.error) {
      toast.error(collectionTranslationApi.error.message);
    }
  }, [collectionTranslationApi.error]);

  const initialValues = useMemo(
    () => ({
      [FORM_FIELDS.SOURCE_LNG]: locale.code,
      // Multi mode binds an array; single mode a string. Seed the matching empty value so the field
      // starts with the right shape (and invalid until a target is chosen).
      [FORM_FIELDS.TARGET_LNG]: targetSelection === "multi" ? [] : "",
      [FORM_FIELDS.HIDDEN_COLLECTION_SLUG]: collection,
    }),
    [locale.code, collection, targetSelection]
  );

  const { form } = CollectionTranslationFormModel.useForm({
    initialValues,
    disabled: collectionTranslationApi.isLoading,
  });

  const selectAll = documentsSelection.selectAll === SelectAllStatus.AllAvailable;
  const selectedCount = selectAll ? documentsSelection.totalDocs : documentsSelection.count;

  const status = collectionTranslationApi.data;
  const panelStatus = deriveCollectionPanelStatus(status);
  const hasAnyCount = !!(
    status &&
    (status.counts.failed || status.counts.running || status.counts.pending)
  );
  const showStatus = collectionTranslationApi.isPending || hasAnyCount;

  const handleSubmit = async (formData: FormValues) => {
    try {
      const { documents } = await queueTranslationApi.mutateAsync({
        ...formData,
        collection_id: documentsSelection.selectedIDs,
        select_all: selectAll,
      });
      reportShortfall(documents, selectedCount);
    } catch (e) {
      handleFormError(e, form, REFUSED);
    }
  };

  return (
    <CollectionTranslationPopup status={panelStatus} selectedCount={selectedCount}>
      <div className={styles.header}>
        <h4 className={styles.title}>Translate documents</h4>
        {autoTranslate && (
          <AutoTranslateMarker
            targets={autoTranslate.targets}
            sourceLocale={autoTranslate.sourceLocale}
          />
        )}
      </div>

      <section className={styles.section}>
        <CollectionTranslationForm
          form={form}
          onSubmit={handleSubmit}
          selectedCount={selectedCount}
          hasDrafts={hasDrafts}
          targetSelection={targetSelection}
        />
      </section>

      {showStatus && (
        <section className={`${styles.section} ${styles["section--status"]}`}>
          <h5 className={styles.eyebrow}>Status</h5>
          <CollectionTranslationProgress
            collection={collection}
            data={collectionTranslationApi.data}
            isPending={collectionTranslationApi.isPending}
          />
        </section>
      )}
    </CollectionTranslationPopup>
  );
}

export default function BulkTranslationDashboard(props: BulkTranslationDashboardProps) {
  const capabilities = TranslationsApi.useTranslatorCapabilities();
  const { permissions } = useAuth();
  const { collection } = useCollectionDashboardUrlParams();
  const mayUpdate = permissions?.collections?.[collection]?.update === true;
  if (!(capabilities.translate && capabilities.translateInBulk && mayUpdate)) return null;
  return <BulkTranslationPanel {...props} hasDrafts={props.hasDrafts && capabilities.publish} />;
}

import type { FormState, SanitizedDocumentPermissions } from "payload";

import {
  useConfig,
  useDocumentInfo,
  useForm,
  useFormBackgroundProcessing,
  useFormProcessing,
  useFormModified,
  useLocale,
} from "@payloadcms/ui";
import { getAutosaveInterval } from "payload/shared";
import { useEffect, useRef, useState } from "react";

import type { EditableSchema } from "../../shared/editableSchema/editableSchema.js";
import type { FormTurns, WriteInTurn } from "./settlingRows.js";
import type { SaveRefusal } from "../../shared/fieldEdit.js";
import type {
  VeEditedField,
  VeDocumentSavedMessage,
  VeEndpointAnswerMessage,
  VeFieldEditRefusedMessage,
  VeLiveDocument,
  VeMediaOptionsAnswerMessage,
  VeMediaPickCancelledMessage,
  VeMediaPickedMessage,
  VeMediaUploadAnswerMessage,
  VeOpenFormsMessage,
  VeRichTextStateMessage,
  VeRichTextStateRefusedMessage,
  VeRowOperationAnswerMessage,
  VeRowOptionsAnswerMessage,
} from "../../shared/protocol.js";
import type { PreviewWindow } from "../instantPreview/usePreviewWindow.js";
import type { OpenForm } from "./formEdit.js";
import type { RowsForm } from "./rowOperation.js";

import { VE_DOCUMENT_SAVED_TYPE, VE_FIELD_EDIT_REFUSED_TYPE } from "../../shared/protocol.js";
import { isPlainObject } from "../../shared/plainObject.js";
import { isSameValue } from "../../shared/sameValue.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { useEditableSchema } from "../instantPreview/useEditableSchema.js";
import { usePreviewWindow } from "../instantPreview/usePreviewWindow.js";
import { openDocumentOf } from "../openField/openDocument.js";
import { savesToldByTheForm } from "../savesToldByTheForm.js";
import { createRemovedRows } from "./removedRows.js";
import { formTurnsOf, writesInTurnOf } from "./settlingRows.js";

export type VeToldToThePage =
  | VeDocumentSavedMessage
  | VeEndpointAnswerMessage
  | VeFieldEditRefusedMessage
  | VeMediaOptionsAnswerMessage
  | VeMediaPickCancelledMessage
  | VeMediaPickedMessage
  | VeMediaUploadAnswerMessage
  | VeOpenFormsMessage
  | VeRichTextStateMessage
  | VeRichTextStateRefusedMessage
  | VeRowOperationAnswerMessage
  | VeRowOptionsAnswerMessage;

export type FormUpdate = { path: string; value: unknown; initialValue?: unknown };

export type HearPreviewPage = (
  message: unknown,
  document: VeLiveDocument,
  form: OpenDocumentForm
) => void;

export interface OpenDocumentForm {
  document(): VeLiveDocument | null;
  isOpen(): boolean;
  held<Held>(read: (form: OpenForm) => Held | null): Held | null;
  rows(): RowsForm | null;
  isSaving(): boolean;
  turns(): FormTurns;
  writeInTurn: WriteInTurn;
  write(update: FormUpdate): boolean;
  tell(message: VeToldToThePage): void;
  refuse(field: VeEditedField, reason: SaveRefusal): void;
}

export type OpenDocument = { form: OpenDocumentForm; document: VeLiveDocument | null };

type OfTheLatestRender = {
  document: VeLiveDocument | null;
  isFormDisabled: boolean;
  isSaving: boolean;
  editableSchema: EditableSchema;
  permissions: SanitizedDocumentPermissions | undefined;
  getFields(): FormState;
  rows: Pick<
    RowsForm,
    "actions" | "entity" | "hasSeveralLocales" | "referencedBlocks" | "visibilityField"
  >;
  write(update: FormUpdate): boolean;
  previewWindow: PreviewWindow;
  hear: HearPreviewPage;
};

type FormValues = Record<string, unknown>;

const NO_AUTOSAVE = null;

const DEFAULT_LANGUAGE = "en";

const autosaveIntervalOf = (entity: unknown): number | null => {
  const versions = isPlainObject(entity) ? entity.versions : null;
  const drafts = isPlainObject(versions) ? versions.drafts : null;
  const autosave = isPlainObject(drafts) ? drafts.autosave : null;
  if (!autosave) return NO_AUTOSAVE;
  const interval = isPlainObject(autosave) ? autosave.interval : undefined;
  return typeof interval === "number" ? interval : getAutosaveInterval({});
};

const valuesOf = (fields: FormState): FormValues =>
  Object.fromEntries(Object.entries(fields).map(([path, { value }]) => [path, value]));

export function useOpenDocumentForm(
  excludeFieldNames: string[] | undefined,
  hear: HearPreviewPage,
  rowVisibilityField: string | null = null
): OpenDocument {
  const {
    addFieldRow,
    disabled: isFormDisabled,
    dispatchFields,
    getFields,
    moveFieldRow,
    removeFieldRow,
    setModified,
  } = useForm();
  const isModified = useFormModified();
  const isSavingInTheBackground = useFormBackgroundProcessing();
  const isSubmitting = useFormProcessing();
  const valuesBeforeTheEdits = useRef<FormValues | null>(null);
  const lastWriteAt = useRef(0);
  const mayHaveBeenAutosaved = useRef(false);
  const isUnmodifiedByARevert = useRef(false);
  const { id, collectionSlug, docPermissions, globalSlug } = useDocumentInfo();
  const { config, getEntityConfig } = useConfig();
  const entity = collectionSlug
    ? getEntityConfig({ collectionSlug })
    : globalSlug
      ? getEntityConfig({ globalSlug })
      : null;
  const holdsAFile = Boolean(entity && "upload" in entity && entity.upload);
  const autosaveInterval = autosaveIntervalOf(entity);
  const editableSchema = useEditableSchema({ collectionSlug, globalSlug }, excludeFieldNames);
  const { code: locale } = useLocale();
  const previewWindow = usePreviewWindow();
  const latest = useRef<OfTheLatestRender | null>(null);
  const isHearing = useRef(false);
  const openDocument = openDocumentOf({ collectionSlug, globalSlug, id });
  const document = openDocument && { ...openDocument, locale };
  const isDocumentOpen = openDocument !== null;

  useEffect(() => {
    latest.current = {
      document,
      editableSchema,
      getFields,
      hear,
      isFormDisabled: Boolean(isFormDisabled),
      isSaving: Boolean(isSavingInTheBackground || isSubmitting),
      permissions: docPermissions,
      previewWindow,
      rows: {
        actions: {
          add: addFieldRow,
          duplicate({ path, rowIndex }) {
            dispatchFields({ path, rowIndex, type: "DUPLICATE_ROW" });
            setModified(true);
          },
          move: moveFieldRow,
          remove: removeFieldRow,
          set({ path, value }) {
            dispatchFields({ path, type: "UPDATE", value });
            setModified(true);
          },
        },
        entity: entity && { fields: entity.fields, slug: entity.slug },
        hasSeveralLocales: config.localization ? config.localization.localeCodes.length > 1 : false,
        referencedBlocks: config.blocksMap,
        visibilityField: rowVisibilityField,
      },
      write: ({ initialValue, path, value }) => {
        const fields = getFields();
        const values = valuesOf(fields);
        const changesTheForm = fields[path]?.value !== value;
        const writtenAt = Date.now();
        if (!isModified) {
          valuesBeforeTheEdits.current = values;
          mayHaveBeenAutosaved.current = false;
        } else if (
          autosaveInterval !== NO_AUTOSAVE &&
          (isSavingInTheBackground || writtenAt - lastWriteAt.current >= autosaveInterval)
        ) {
          mayHaveBeenAutosaved.current = true;
        }
        lastWriteAt.current = writtenAt;
        dispatchFields({
          path,
          type: "UPDATE",
          value,
          ...(initialValue !== undefined && { initialValue }),
        });
        const before = valuesBeforeTheEdits.current;
        const isAsBefore =
          !holdsAFile &&
          !mayHaveBeenAutosaved.current &&
          before !== null &&
          isSameValue({ ...values, [path]: value }, before);
        isUnmodifiedByARevert.current = isAsBefore && isModified;
        setModified(!isAsBefore);
        return changesTheForm;
      },
    };
    formTurnsOf(getFields).rendered();
  });

  const [removedRows] = useState(createRemovedRows);

  const [form] = useState<OpenDocumentForm>(() => {
    const tell = (message: VeToldToThePage) => {
      const shown = latest.current?.previewWindow;
      if (shown?.origin) shown.getWindow()?.postMessage(message, shown.origin);
    };
    return {
      document: () => latest.current?.document ?? null,
      held(read) {
        const current = latest.current;
        if (!current?.document || current.isFormDisabled) return null;
        return read({
          document: current.document,
          editableSchema: current.editableSchema,
          formState: current.getFields(),
          permissions: current.permissions,
        });
      },
      isSaving: () => latest.current?.isSaving ?? false,
      isOpen: () => isHearing.current && Boolean(latest.current?.previewWindow.origin),
      rows() {
        const current = latest.current;
        if (!current?.document) return null;
        return {
          get actions() {
            return (latest.current ?? current).rows.actions;
          },
          document: current.document,
          get entity() {
            return (latest.current ?? current).rows.entity;
          },
          hasSeveralLocales: current.rows.hasSeveralLocales,
          get isDisabled() {
            return latest.current?.isFormDisabled ?? true;
          },
          isSaving: () => latest.current?.isSaving ?? false,
          untilRendered: (withinMs) => formTurnsOf(getFields).untilRendered(withinMs),
          languages: [window.document.documentElement.lang, DEFAULT_LANGUAGE],
          get permissions() {
            return latest.current?.permissions;
          },
          readFormState: () => latest.current?.getFields() ?? {},
          get referencedBlocks() {
            return (latest.current ?? current).rows.referencedBlocks;
          },
          removedRows,
          get visibilityField() {
            return (latest.current ?? current).rows.visibilityField;
          },
        };
      },
      turns: () => formTurnsOf(getFields),
      writeInTurn(write, refuse) {
        writesInTurnOf(formTurnsOf(getFields), () => latest.current?.getFields() ?? {})(
          write,
          refuse
        );
      },
      refuse(field, reason) {
        tell({ ...field, reason, type: VE_FIELD_EDIT_REFUSED_TYPE });
      },
      tell,
      write: (update) => latest.current?.write(update) ?? false,
    };
  });

  const wasModified = useRef(isModified);
  const isAutosaved = autosaveInterval !== NO_AUTOSAVE;
  useEffect(() => {
    const wasModifiedBefore = wasModified.current;
    wasModified.current = isModified;
    const saved = latest.current?.document;
    const wasReverted = isUnmodifiedByARevert.current;
    isUnmodifiedByARevert.current = false;
    if (!isAutosaved || !wasModifiedBefore || isModified || !saved || wasReverted) return;
    savesToldByTheForm.remember(documentAddressOf(saved));
    form.tell({ ...saved, type: VE_DOCUMENT_SAVED_TYPE });
  }, [form, isAutosaved, isModified]);

  const { hear: hearPreviewWindow } = previewWindow;

  useEffect(() => {
    if (!isDocumentOpen) return;
    isHearing.current = true;
    const stopHearing = hearPreviewWindow((message) => {
      const current = latest.current;
      if (current?.document) current.hear(message, current.document, form);
    });
    return () => {
      isHearing.current = false;
      stopHearing();
    };
  }, [form, hearPreviewWindow, isDocumentOpen]);

  return { document, form };
}

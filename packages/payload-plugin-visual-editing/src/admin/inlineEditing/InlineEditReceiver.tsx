"use client";

import { useContext, useEffect, useState } from "react";

import type { VeAdminCapability, VeLiveDocument } from "../../shared/protocol.js";
import type { OpenForms } from "../openField/openForms.js";
import type { HearPreviewPage, OpenDocumentForm } from "./useOpenDocumentForm.js";

import { NOT_EDITABLE, SAVE_FAILED } from "../../shared/fieldEdit.js";
import { VE_OPEN_FORMS_TYPE } from "../../shared/protocol.js";
import { ROW_CAPABILITIES } from "../leftPreviewPages.js";
import { OpenFormsContext } from "../openField/openForms.js";
import { useAdminApiUrl } from "../useAdminApiUrl.js";
import { answerEndpointRequest } from "./endpointProxy.js";
import { formEditOf } from "./formEdit.js";
import {
  editOfAnotherDocument,
  editOfDocument,
  endpointRequestOf,
  isAnnouncedByThePage,
  rowPreparationOf,
  rowsRequestOf,
} from "./pageMessages.js";
import { prepareANewRow } from "./rowOperation.js";
import { answerRowsRequest, takeBackUnsavedRows } from "./rowsRequest.js";
import { createUnsavedRowOperations } from "./unsavedRowOperations.js";
import { useFailedAutosaves } from "./useFailedAutosaves.js";
import { useOpenDocumentForm } from "./useOpenDocumentForm.js";
import { useWrittenElsewhere } from "./useWrittenElsewhere.js";
import { useRowTemplates } from "./useRowTemplates.js";

const NO_CAPABILITIES: readonly VeAdminCapability[] = [];

const tellOpenForms = (
  openForms: OpenForms,
  form: OpenDocumentForm,
  document: VeLiveDocument | null,
  supports: readonly VeAdminCapability[]
) => {
  form.tell({
    open: openForms.documents(),
    supports: [...supports],
    takesEdits: document,
    type: VE_OPEN_FORMS_TYPE,
  });
};

export function InlineEditReceiver({
  excludeFieldNames,
  rowOperations = true,
  rowVisibilityField,
}: {
  excludeFieldNames?: string[];
  rowOperations?: boolean;
  rowVisibilityField?: string;
}) {
  const openForms = useContext(OpenFormsContext);
  const apiUrl = useAdminApiUrl();
  const supports = rowOperations ? ROW_CAPABILITIES : NO_CAPABILITIES;
  const rowTemplates = useRowTemplates();
  const [unsavedRows] = useState(createUnsavedRowOperations);

  const hear: HearPreviewPage = (message, opened, open) => {
    if (isAnnouncedByThePage(message)) {
      tellOpenForms(openForms, open, opened, supports);
      return;
    }
    const preparation = rowOperations ? rowPreparationOf(message, opened) : null;
    if (preparation) {
      const rows = open.rows();
      if (rows) prepareANewRow(rows, preparation.field, preparation.row, rowTemplates);
      return;
    }
    const rowsRequest = rowOperations ? rowsRequestOf(message, opened) : null;
    if (rowsRequest) {
      void answerRowsRequest(rowsRequest, open, rowTemplates, unsavedRows);
      return;
    }
    const endpointRequest = endpointRequestOf(message);
    if (endpointRequest) {
      void answerEndpointRequest(endpointRequest, apiUrl, open.tell);
      return;
    }
    const misdirected = editOfAnotherDocument(message, opened);
    if (misdirected) {
      open.refuse(misdirected, NOT_EDITABLE);
      return;
    }
    const edit = editOfDocument(message, opened);
    if (!edit) return;
    const { value: _value, ...edited } = edit;
    open.writeInTurn(
      () => {
        const formEdit = open.held((held) => formEditOf(edit, held));
        if (!formEdit) open.refuse(edited, NOT_EDITABLE);
        return formEdit !== null && open.write(formEdit);
      },
      () => open.refuse(edited, SAVE_FAILED)
    );
  };

  const { document, form } = useOpenDocumentForm(excludeFieldNames, hear, rowVisibilityField);
  useFailedAutosaves(form, unsavedRows, (operations) =>
    takeBackUnsavedRows(operations, form, rowTemplates)
  );
  useWrittenElsewhere(form);

  const documentKey = document && JSON.stringify(document);

  useEffect(() => {
    if (!documentKey) return;
    const tell = () => tellOpenForms(openForms, form, form.document(), supports);
    tell();
    return openForms.subscribe(tell);
  }, [documentKey, form, openForms, supports]);

  return null;
}

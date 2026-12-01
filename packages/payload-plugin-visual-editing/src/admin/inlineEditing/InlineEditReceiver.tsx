"use client";

import { useConfig } from "@payloadcms/ui";
import { useContext, useEffect, useState } from "react";

import type { FormState } from "payload";

import type { VeAdminCapability, VeLiveDocument } from "../../shared/protocol.js";
import type { OpenForms } from "../openField/openForms.js";
import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { NOT_EDITABLE, SAVE_FAILED } from "../../shared/fieldEdit.js";
import { VE_OPEN_FORMS_TYPE } from "../../shared/protocol.js";
import { OpenFormsContext } from "../openField/openForms.js";
import { answerEndpointRequest } from "./endpointProxy.js";
import { formEditOf } from "./formEdit.js";
import {
  editOfAnotherDocument,
  editOfDocument,
  endpointRequestOf,
  isAnnouncedByThePage,
  rowsRequestOf,
} from "./pageMessages.js";
import { answerRowsRequest } from "./rowsRequest.js";
import { createWritesOfASettledForm } from "./settlingRows.js";
import { useOpenDocumentForm } from "./useOpenDocumentForm.js";
import { useRowStateBuilder } from "./useRowStateBuilder.js";

const ROWS: readonly VeAdminCapability[] = ["rows"];

const NO_CAPABILITIES: readonly VeAdminCapability[] = [];

const NO_FORM_STATE: FormState = {};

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
}: {
  excludeFieldNames?: string[];
  rowOperations?: boolean;
}) {
  const openForms = useContext(OpenFormsContext);
  const { config } = useConfig();
  const supports = rowOperations ? ROWS : NO_CAPABILITIES;
  const [writeOnceSettled] = useState(createWritesOfASettledForm);
  const rowStateBuilder = useRowStateBuilder();

  const { document, form } = useOpenDocumentForm(excludeFieldNames, (message, opened, open) => {
    if (isAnnouncedByThePage(message)) {
      tellOpenForms(openForms, open, opened, supports);
      return;
    }
    const rowsRequest = rowOperations ? rowsRequestOf(message, opened) : null;
    if (rowsRequest) {
      void answerRowsRequest(rowsRequest, open, rowStateBuilder);
      return;
    }
    const endpointRequest = endpointRequestOf(message);
    if (endpointRequest) {
      const apiUrl = `${config.serverURL}${config.routes.api}`;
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
    writeOnceSettled(
      {
        isSaving: () => false,
        readFormState: () => open.held(({ formState }) => formState) ?? NO_FORM_STATE,
      },
      () => {
        const formEdit = open.held((held) => formEditOf(edit, held));
        if (formEdit) open.write(formEdit);
        else open.refuse(edited, NOT_EDITABLE);
      },
      () => open.refuse(edited, SAVE_FAILED)
    );
  });

  const documentKey = document && JSON.stringify(document);

  useEffect(() => {
    if (!documentKey) return;
    const tell = () => tellOpenForms(openForms, form, form.document(), supports);
    tell();
    return openForms.subscribe(tell);
  }, [documentKey, form, openForms, supports]);

  return null;
}

"use client";

import { useConfig } from "@payloadcms/ui";
import { useContext, useEffect } from "react";

import type { VeLiveDocument } from "../../shared/protocol.js";
import type { OpenForms } from "../openField/openForms.js";
import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { NOT_EDITABLE } from "../../shared/fieldEdit.js";
import { isPlainObject } from "../../shared/plainObject.js";
import {
  VE_FIELDS_RENDERED_TYPE,
  VE_FRAME_HELLO_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
  VE_OPEN_FORMS_TYPE,
} from "../../shared/protocol.js";
import { OpenFormsContext } from "../openField/openForms.js";
import { answerEndpointRequest, endpointRequestOf } from "./endpointProxy.js";
import { editOfAnotherDocument, editOfDocument, formEditOf } from "./formEdit.js";
import { useOpenDocumentForm } from "./useOpenDocumentForm.js";

const PAGE_ANNOUNCEMENTS: ReadonlySet<unknown> = new Set([
  VE_FIELDS_RENDERED_TYPE,
  VE_FRAME_HELLO_TYPE,
  VE_OPEN_FORMS_REQUEST_TYPE,
]);

const isAnnouncedByThePage = (message: unknown): boolean =>
  isPlainObject(message) && PAGE_ANNOUNCEMENTS.has(message.type);

const tellOpenForms = (
  openForms: OpenForms,
  form: OpenDocumentForm,
  document: VeLiveDocument | null
) => {
  form.tell({ open: openForms.documents(), takesEdits: document, type: VE_OPEN_FORMS_TYPE });
};

export function InlineEditReceiver({ excludeFieldNames }: { excludeFieldNames?: string[] }) {
  const openForms = useContext(OpenFormsContext);
  const { config } = useConfig();

  const { document, form } = useOpenDocumentForm(excludeFieldNames, (message, opened, open) => {
    if (isAnnouncedByThePage(message)) {
      tellOpenForms(openForms, open, opened);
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
    const formEdit = open.held((held) => formEditOf(edit, held));
    if (!formEdit) {
      const { value: _value, ...refused } = edit;
      open.refuse(refused, NOT_EDITABLE);
      return;
    }
    open.write(formEdit);
  });

  const documentKey = document && JSON.stringify(document);

  useEffect(() => {
    if (!documentKey) return;
    const tell = () => tellOpenForms(openForms, form, form.document());
    tell();
    return openForms.subscribe(tell);
  }, [documentKey, form, openForms]);

  return null;
}

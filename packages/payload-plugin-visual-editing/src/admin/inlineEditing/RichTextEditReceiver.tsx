"use client";

import { useAuth, useConfig } from "@payloadcms/ui";
import { useEffect, useRef } from "react";

import type { VeEditedField } from "../../shared/protocol.js";
import type { PostedRichTextEdit } from "./pageMessages.js";
import type { OpenDocumentForm } from "./useOpenDocumentForm.js";

import { NOT_EDITABLE, SAVE_FAILED } from "../../shared/fieldEdit.js";
import { VE_RICH_TEXT_STATE_REFUSED_TYPE, VE_RICH_TEXT_STATE_TYPE } from "../../shared/protocol.js";
import { documentAddressOf } from "../../shared/veDocument.js";
import { allowedFormatsOf } from "../../shared/richText/formats.js";
import {
  endedEditOfDocument,
  richTextEditOfDocument,
  stateRequestOfDocument,
} from "./pageMessages.js";
import {
  createRunningEdits,
  fetchEditorFormatsFrom,
  richTextFormEditOf,
  richTextOfForm,
  stateForThePage,
} from "./richTextFormEdit.js";
import { useOpenDocumentForm } from "./useOpenDocumentForm.js";

export function RichTextEditReceiver({ excludeFieldNames }: { excludeFieldNames?: string[] }) {
  const runningEdits = useRef(createRunningEdits()).current;
  const { config } = useConfig();
  const { user } = useAuth();
  const editorFormatsOf = fetchEditorFormatsFrom(
    `${config.serverURL}${config.routes.api}`,
    user?.id
  );

  const heldInForm = (form: OpenDocumentForm, field: VeEditedField) =>
    form.held((open) => richTextOfForm(field, open));

  const answer = async (form: OpenDocumentForm, field: VeEditedField) => {
    const ofEditor = heldInForm(form, field) ? await editorFormatsOf(field) : null;
    const document = form.document();
    const isStillOpen = document && documentAddressOf(document) === documentAddressOf(field);
    if (!form.isOpen() || !isStillOpen) return;
    const held = heldInForm(form, field);
    if (!held) {
      form.tell({ ...field, reason: NOT_EDITABLE, type: VE_RICH_TEXT_STATE_REFUSED_TYPE });
      return;
    }
    const formats = allowedFormatsOf(ofEditor, held.value);
    runningEdits.answered(field, { formats, state: held.value });
    form.tell({ ...field, formats, state: stateForThePage(held), type: VE_RICH_TEXT_STATE_TYPE });
  };

  const writeEditIntoForm = (form: OpenDocumentForm, edit: PostedRichTextEdit) => {
    form.writeInTurn(
      () => {
        const formEdit = form.held((open) =>
          richTextFormEditOf(edit, open, runningEdits.beginningOf(edit.field))
        );
        if (formEdit) form.write({ initialValue: formEdit.value, ...formEdit });
        else form.refuse(edit.field, NOT_EDITABLE);
        return formEdit !== null;
      },
      () => form.refuse(edit.field, SAVE_FAILED)
    );
  };

  const { document } = useOpenDocumentForm(excludeFieldNames, (message, open, form) => {
    const asked = stateRequestOfDocument(message, open);
    if (asked) void answer(form, asked);
    const edit = richTextEditOfDocument(message, open);
    if (edit) writeEditIntoForm(form, edit);
    const ended = endedEditOfDocument(message, open);
    if (ended) runningEdits.ended(ended);
  });

  const { collectionSlug, docId, kind, locale } = document ?? {};

  useEffect(() => () => runningEdits.forget(), [collectionSlug, docId, kind, locale, runningEdits]);

  return null;
}

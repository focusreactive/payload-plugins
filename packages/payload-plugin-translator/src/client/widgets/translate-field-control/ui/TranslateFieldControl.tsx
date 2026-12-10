"use client";

import {
  useConfig,
  useDocumentInfo,
  useField,
  useForm,
  useFormFields,
  useLocale,
  useTranslation,
} from "@payloadcms/ui";
import { useRef, useState } from "react";

import { localeChoicesOf, useTranslateField } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { fieldControlView, localePairOf, outcomeOf } from "../model/fieldControl.js";
import type { LocaleCode } from "../../../../types/wire/primitives.js";
import type { ControlOutcome } from "../model/FieldControl.types.js";
import type { LabelledField } from "../model/FieldLabel.shapes.js";
import { fieldLabelOf } from "../model/fieldLabel.js";
import { isListed, viewedDocument } from "../model/viewedDocument.js";
import { ControlBody } from "./ControlBody.js";

import styles from "./styles.module.scss";

const IDLE: ControlOutcome = { kind: "idle" };

const unlessMadeFor = (target: LocaleCode) => {
  return (current: ControlOutcome): ControlOutcome =>
    "target" in current && current.target === target ? IDLE : current;
};

const asError = (reason: unknown): Error => {
  return reason instanceof Error ? reason : new Error(String(reason));
};

/**
 * Per-field Translate control for `admin.components.beforeInput`: translates the saved value in the
 * original into the edited locale and writes it to the form only; Payload's Save persists it.
 *
 * @param props Payload's `beforeInput` props; only `field` is read, and its label names the field
 *   in the control's button names.
 * @returns The control, or `null` when field translation is not allowed, the document is not saved
 *   (a new document, or a global never saved) or is a global the plugin does not list, the config
 *   has no localization, or the edited locale is the original.
 */
const TranslateFieldControl = ({ field }: { field: LabelledField }) => {
  const { abilities, rights, globals } = useTranslateKitConfig();
  const { i18n } = useTranslation();
  const { value, path } = useField<unknown>();
  const locale = useLocale();
  const documentInfo = useDocumentInfo();
  const { config } = useConfig();
  const { setModified, setProcessing } = useForm();
  const dispatchFields = useFormFields(([, dispatch]) => dispatch);
  const { mutateAsync } = useTranslateField();
  const [outcome, setOutcome] = useState<ControlOutcome>(IDLE);

  const target = locale?.code ?? "";
  const currentTarget = useRef(target);
  const inFlight = useRef(0);
  currentTarget.current = target;
  const { localization } = config;
  const pair = localization
    ? localePairOf({
        locales: localeChoicesOf(localization.locales),
        defaultLocale: localization.defaultLocale,
        target,
      })
    : null;
  const viewed = viewedDocument(documentInfo);
  if (
    !abilities.translateField ||
    !rights.translate ||
    pair === null ||
    viewed.state !== "saved" ||
    !isListed(viewed.address, globals)
  ) {
    return null;
  }
  const { address } = viewed;
  const view = fieldControlView({ pair, outcome });

  const writeFieldValue = (next: unknown) => {
    dispatchFields({ type: "UPDATE", path, value: next, initialValue: next });
    setModified(true);
  };

  const translate = async (previous: unknown) => {
    const request = { previous, target };
    setOutcome({ kind: "translating", ...request });
    inFlight.current += 1;
    setProcessing(true);
    try {
      const answer = await mutateAsync({ document: address, fieldPath: path, targetLng: target });
      if (currentTarget.current !== target) {
        setOutcome(unlessMadeFor(target));
        return;
      }
      if (answer.status === "translated") writeFieldValue(answer.value);
      setOutcome(outcomeOf(answer, request));
    } catch (reason) {
      if (currentTarget.current !== target) setOutcome(unlessMadeFor(target));
      else setOutcome({ kind: "failed", ...request, error: asError(reason) });
    } finally {
      inFlight.current -= 1;
      setProcessing(inFlight.current > 0);
    }
  };

  const repeat = () => {
    if (outcome.kind === "translated" || outcome.kind === "failed") {
      void translate(outcome.previous);
    }
  };

  const undo = () => {
    if (outcome.kind !== "translated") return;
    writeFieldValue(outcome.previous);
    setOutcome(IDLE);
  };

  return (
    <div className={styles.control}>
      <ControlBody
        view={view}
        fieldLabel={fieldLabelOf(field, i18n)}
        pair={pair}
        onTranslate={() => {
          void translate(value);
        }}
        onUndo={undo}
        onRepeat={repeat}
      />
    </div>
  );
};

export default TranslateFieldControl;

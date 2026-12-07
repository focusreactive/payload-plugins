"use client";

import {
  useConfig,
  useDocumentInfo,
  useField,
  useForm,
  useFormFields,
  useLocale,
} from "@payloadcms/ui";
import { useMemo, useState } from "react";

import { localeChoicesOf, useTranslateField } from "../../../entities/translation/index.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";
import { LanguageTranslateIcon } from "../../../shared/lib/assets/icons/LanguageTranslateIcon.js";
import Button from "../../../shared/ui/Button/index.js";
import InfoPopover from "../../../shared/ui/InfoPopover/index.js";
import { fieldControlView, originalFor, outcomeOf } from "../model/fieldControl.js";
import type { ControlOutcome, FieldControlView } from "../model/FieldControl.types.js";

import styles from "./styles.module.scss";

const SAVE_HINT = "Save the document to translate this field from the original.";

const asError = (reason: unknown): Error => {
  return reason instanceof Error ? reason : new Error(String(reason));
};

function DisabledTranslate({ hint }: { hint: string }) {
  return (
    <>
      <InfoPopover label="Why Translate is unavailable" content={hint} />
      <Button type="button" $variant="outlined-light" $size="sm" disabled>
        Translate
      </Button>
    </>
  );
}

type ControlBodyProps = {
  view: Exclude<FieldControlView, { kind: "hidden" }>;
  translateTitle: string | undefined;
  onTranslate: () => void;
  onUndo: () => void;
  onRepeat: () => void;
};

function ControlBody({ view, translateTitle, onTranslate, onUndo, onRepeat }: ControlBodyProps) {
  switch (view.kind) {
    case "unsaved":
      return <DisabledTranslate hint={SAVE_HINT} />;
    case "unpaired":
      return <DisabledTranslate hint={view.hint} />;
    case "translating":
      return (
        <span role="status" className={styles.progress}>
          <span aria-hidden="true" className={styles.spinner} />
          Translating
        </span>
      );
    case "translated":
      return (
        <>
          <Button type="button" $variant="outlined-light" $size="sm" onClick={onUndo}>
            Undo
          </Button>
          <Button type="button" $variant="outlined-light" $size="sm" onClick={onRepeat}>
            Again
          </Button>
        </>
      );
    case "failed":
      return (
        <>
          <span role="alert" className={styles.error} title={view.error.message}>
            <span aria-hidden="true">!</span> Couldn&rsquo;t translate
          </span>
          <Button type="button" $variant="outlined-light" $size="sm" onClick={onRepeat}>
            Try again
          </Button>
        </>
      );
    case "ready":
      return (
        <>
          {view.notice && (
            <span
              role="status"
              className={view.notice.level === "warning" ? styles.warning : styles.notice}
            >
              {view.notice.message}
            </span>
          )}
          <button
            type="button"
            className={styles.translate}
            title={translateTitle}
            onClick={onTranslate}
          >
            <LanguageTranslateIcon />
            Translate
          </button>
        </>
      );
    default: {
      const exhaustive: never = view;
      return exhaustive;
    }
  }
}

/**
 * Per-field Translate control for `admin.components.beforeInput`: translates the saved value in the
 * original into the edited locale and writes it to the form only; Payload's Save persists it.
 */
const TranslateFieldControl = () => {
  const { abilities } = useTranslateKitConfig();
  const { value, path } = useField<unknown>();
  const locale = useLocale();
  const { collectionSlug, id } = useDocumentInfo();
  const { config } = useConfig();
  const { setModified, setProcessing } = useForm();
  const dispatchFields = useFormFields(([, dispatch]) => dispatch);
  const { mutateAsync } = useTranslateField();
  const [outcome, setOutcome] = useState<ControlOutcome>({ kind: "idle" });

  const target = locale?.code ?? "";
  const { localization } = config;
  const original = useMemo(
    () =>
      localization
        ? originalFor({
            locales: localeChoicesOf(localization.locales),
            defaultLocale: localization.defaultLocale,
            target,
          })
        : null,
    [localization, target]
  );
  const saved = collectionSlug !== undefined && id !== undefined && id !== null;
  const view = fieldControlView({ allowed: abilities.translateField, saved, original, outcome });

  const writeFieldValue = (next: unknown) => {
    dispatchFields({ type: "UPDATE", path, value: next, initialValue: next });
    setModified(true);
  };

  const translate = async (previous: unknown) => {
    if (!saved) return;
    setOutcome({ kind: "translating", previous });
    setProcessing(true);
    try {
      const answer = await mutateAsync({
        collectionSlug,
        fieldPath: path,
        targetLng: target,
        docId: id,
      });
      if (answer.status === "translated") writeFieldValue(answer.value);
      setOutcome(outcomeOf(answer, { previous }));
    } catch (reason) {
      setOutcome({ kind: "failed", previous, error: asError(reason) });
    } finally {
      setProcessing(false);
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
    setOutcome({ kind: "idle" });
  };

  if (view.kind === "hidden") return null;
  return (
    <div className={styles.control}>
      <ControlBody
        view={view}
        translateTitle={original ? `From ${original.label}` : undefined}
        onTranslate={() => void translate(value)}
        onUndo={undo}
        onRepeat={repeat}
      />
    </div>
  );
};

export default TranslateFieldControl;

"use client";

import type { ReactNode } from "react";

import Button from "../../../shared/ui/Button/index";
import { Hint } from "../../../shared/ui/Hint/index";
import hit from "../../../shared/ui/HitArea/styles.module.scss";
import { TranslateButton } from "../../../shared/ui/TranslateButton/index";
import type { FieldControlView, LocalePair } from "../model/FieldControl.types";
import {
  againName,
  directionText,
  translateName,
  translatingName,
  undoName,
} from "../model/fieldControlText";

import styles from "./styles.module.scss";

type ButtonView = Exclude<FieldControlView, { kind: "unpaired" }>;

type ControlBodyProps = {
  view: FieldControlView;
  fieldLabel: string;
  pair: LocalePair;
  onTranslate: () => void;
  onUndo: () => void;
  onRepeat: () => void;
};

type Translate = {
  name: string | undefined;
  words: string;
  busy: boolean;
  onPress: () => void;
};

function Lead({
  view,
  fieldLabel,
  onUndo,
}: Pick<ControlBodyProps, "view" | "fieldLabel" | "onUndo">): ReactNode {
  if (view.kind === "translated") {
    return (
      <Button
        type="button"
        className={hit.hitArea}
        $variant="outlined-light"
        $size="sm"
        aria-label={undoName(fieldLabel)}
        onClick={onUndo}
      >
        Undo
      </Button>
    );
  }
  if (view.kind === "failed") {
    return (
      <Hint text={view.error.message}>
        <span role="alert" className={styles.error}>
          <span aria-hidden="true">!</span> Couldn&rsquo;t translate
        </span>
      </Hint>
    );
  }
  if (view.kind === "ready" && view.notice) {
    return (
      <span
        role="status"
        className={view.notice.level === "warning" ? styles.warning : styles.notice}
      >
        {view.notice.message}
      </span>
    );
  }
  return null;
}

function translateOf(
  view: ButtonView,
  { fieldLabel, pair, onTranslate, onRepeat }: ControlBodyProps
): Translate {
  const ready = {
    name: translateName(fieldLabel, pair.original.label, pair.target.label),
    words: directionText(pair.original.code, pair.target.code),
    busy: false,
    onPress: onTranslate,
  };
  switch (view.kind) {
    case "translating":
      return { ...ready, name: translatingName(fieldLabel, pair.target.label), busy: true };
    case "translated":
      return {
        ...ready,
        name: againName(fieldLabel, pair.original.label),
        words: "Again",
        onPress: onRepeat,
      };
    case "failed":
      return { ...ready, name: undefined, words: "Try again", onPress: onRepeat };
    case "ready":
      return ready;
  }
}

export function ControlBody(props: ControlBodyProps) {
  const { view } = props;
  if (view.kind === "unpaired") {
    return (
      <span role="status" className={styles.warning}>
        {view.hint}
      </span>
    );
  }
  const translate = translateOf(view, props);
  return (
    <>
      <Lead view={view} fieldLabel={props.fieldLabel} onUndo={props.onUndo} />
      <Hint text={(view.kind === "ready" && translate.name) || ""}>
        <TranslateButton
          size="sm"
          $variant="outlined-light"
          className={hit.hitArea}
          reason={null}
          busy={translate.busy}
          aria-label={translate.name}
          onClick={translate.onPress}
        >
          {translate.words}
        </TranslateButton>
      </Hint>
    </>
  );
}

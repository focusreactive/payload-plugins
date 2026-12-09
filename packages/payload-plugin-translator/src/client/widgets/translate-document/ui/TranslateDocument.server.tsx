import type { BeforeDocumentControlsServerProps } from "payload";

import { localeChoicesOf } from "../../../entities/translation/model/localeChoices.js";

import TranslateDocument from "./TranslateDocument.js";

type TranslateDocumentServerProps = BeforeDocumentControlsServerProps & {
  collectionSlug: string;
};

async function TranslateDocumentServer(props: TranslateDocumentServerProps) {
  if (!props.id) return null;

  const { localization } = props.payload.config;
  return (
    <TranslateDocument
      collection={props.collectionSlug}
      id={String(props.id)}
      locales={localization ? localeChoicesOf(localization.locales) : []}
    />
  );
}

export default TranslateDocumentServer;

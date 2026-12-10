import type { BeforeDocumentControlsServerProps } from "payload";

import type { DocumentAddress } from "../../../entities/translation/index.js";
import { localeChoicesOf } from "../../../entities/translation/model/localeChoices.js";

import TranslateDocument from "./TranslateDocument.js";

type OnACollectionDocument = { collectionSlug: string; globalSlug?: undefined };
type OnAGlobal = { globalSlug: string; collectionSlug?: undefined };

type TranslateDocumentServerProps = BeforeDocumentControlsServerProps &
  (OnACollectionDocument | OnAGlobal);

const addressOf = (props: TranslateDocumentServerProps): DocumentAddress | null => {
  if (props.globalSlug !== undefined) return { kind: "global", global: props.globalSlug };
  if (!props.id) return null;
  return { kind: "collection", collection: props.collectionSlug, id: String(props.id) };
};

async function TranslateDocumentServer(props: TranslateDocumentServerProps) {
  const document = addressOf(props);
  if (document === null) return null;

  const { localization } = props.payload.config;
  return (
    <TranslateDocument
      document={document}
      locales={localization ? localeChoicesOf(localization.locales) : []}
    />
  );
}

export default TranslateDocumentServer;

import { headers as getHeaders } from "next/headers";
import type { BeforeDocumentControlsServerProps, CollectionConfig } from "payload";

import type { TranslatorAccess } from "../../../../types/TranslatorAccess.types.js";
import { askFromThePanel } from "../../../../server/shared/access/askFromThePanel.js";
import { localeChoicesOf } from "../../../entities/translation/model/localeChoices.js";

import TranslateDocument from "./TranslateDocument.js";

type TranslateDocumentServerProps = BeforeDocumentControlsServerProps & {
  collection: CollectionConfig;
  access: TranslatorAccess;
};

async function TranslateDocumentServer(props: TranslateDocumentServerProps) {
  const headers = await getHeaders();
  const mayEnqueue = await askFromThePanel(props.access, "translate", {
    payload: props.payload,
    user: props.user,
    headers,
  });

  if (!mayEnqueue) return null;
  if (!props.id) return null;

  const { localization } = props.payload.config;
  return (
    <TranslateDocument
      collection={props.collection.slug}
      id={String(props.id)}
      locales={localization ? localeChoicesOf(localization.locales) : []}
    />
  );
}

export default TranslateDocumentServer;

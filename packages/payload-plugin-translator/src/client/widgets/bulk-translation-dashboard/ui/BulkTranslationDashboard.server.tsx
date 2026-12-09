import { headers as getHeaders } from "next/headers";
import type { BeforeListTableServerProps } from "payload";

import type { TranslatorAccess } from "../../../../types/TranslatorAccess.types.js";
import { askFromThePanel } from "../../../../server/shared/access/askFromThePanel.js";
import { localeChoicesOf } from "../../../entities/translation/model/localeChoices.js";

import BulkTranslationDashboard from "./BulkTranslationDashboard.js";

type BulkTranslationDashboardServerProps = BeforeListTableServerProps & {
  access: TranslatorAccess;
};

const BulkTranslationDashboardServer = async (props: BulkTranslationDashboardServerProps) => {
  const headers = await getHeaders();
  const mayEnqueue = await askFromThePanel(props.access, "translateInBulk", {
    payload: props.payload,
    user: props.user,
    headers,
  });

  if (!mayEnqueue) return null;
  if (!props.collectionSlug) return null;

  const { localization } = props.payload.config;
  return (
    <BulkTranslationDashboard
      collection={props.collectionSlug}
      locales={localization ? localeChoicesOf(localization.locales) : []}
      defaultLocale={localization ? localization.defaultLocale : undefined}
    />
  );
};

export default BulkTranslationDashboardServer;

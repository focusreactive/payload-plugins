import type { BeforeListTableServerProps } from "payload";

import { localeChoicesOf } from "../../../entities/translation/model/localeChoices.js";

import { labelText } from "../model/labelText.js";
import BulkTranslationDashboard from "./BulkTranslationDashboard.js";

const BulkTranslationDashboardServer = async (props: BeforeListTableServerProps) => {
  if (props.params?.segments?.[2] === "trash") return null;

  if (!props.collectionSlug) return null;

  const { localization } = props.payload.config;
  const labels = props.payload.collections[props.collectionSlug]?.config.labels;
  return (
    <BulkTranslationDashboard
      collection={props.collectionSlug}
      labels={{
        singular: labelText(labels?.singular, props.i18n),
        plural: labelText(labels?.plural, props.i18n),
      }}
      locales={localization ? localeChoicesOf(localization.locales) : []}
      defaultLocale={localization ? localization.defaultLocale : undefined}
    />
  );
};

export default BulkTranslationDashboardServer;

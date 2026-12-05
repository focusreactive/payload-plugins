import type { CollectionConfig } from "payload";

import type { TranslatorAccess } from "../../../../types/TranslatorAccess.types.js";
import type { RawPayloadComponentExport } from "../../../../types/PayloadComponentExport.js";
import { clientComponentPath } from "../../../shared/utils/componentPath.js";

export class TranslateDocumentExport implements RawPayloadComponentExport {
  serverProps?: object | undefined;

  readonly collection: CollectionConfig;
  readonly access: TranslatorAccess;

  constructor(collection: CollectionConfig, access: TranslatorAccess) {
    this.collection = collection;
    this.access = access;
    this.serverProps = { collection, access };
  }
  path = clientComponentPath("widgets/translate-document/ui/TranslateDocument.server");
}

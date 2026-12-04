import type { CollectionConfig } from "payload";

import type { RawPayloadComponentExport } from "../../../../types/PayloadComponentExport.js";
import type { TargetSelectionMode } from "../../../../types/TargetSelection.js";
import { clientComponentPath } from "../../../shared/utils/componentPath.js";

export class TranslateDocumentExport implements RawPayloadComponentExport {
  serverProps?: object | Record<string, any> | undefined;

  constructor(
    readonly collection: CollectionConfig,
    readonly targetSelection: TargetSelectionMode = "single"
  ) {
    this.serverProps = { collection, targetSelection };
  }
  path = clientComponentPath("widgets/translate-document/ui/TranslateDocument.server");
}

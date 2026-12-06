import type { TranslatorAccess } from "../../../../types/TranslatorAccess.types.js";
import type { RawPayloadComponentExport } from "../../../../types/PayloadComponentExport.js";
import { clientComponentPath } from "../../../shared/utils/componentPath.js";

export class BulkDocumentTranslationDashboard implements RawPayloadComponentExport {
  serverProps?: object | undefined;

  readonly access: TranslatorAccess;

  constructor(access: TranslatorAccess) {
    this.access = access;
    this.serverProps = { access };
  }
  path = clientComponentPath(
    "widgets/bulk-translation-dashboard/ui/BulkTranslationDashboard.server"
  );
}

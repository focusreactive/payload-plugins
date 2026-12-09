import type { RawPayloadComponentExport } from "../../../../types/PayloadComponentExport.js";
import { clientComponentPath } from "../../../shared/utils/componentPath.js";

export class TranslateFieldControlExport implements RawPayloadComponentExport {
  path = clientComponentPath("widgets/translate-field-control/ui/TranslateFieldControl");
}

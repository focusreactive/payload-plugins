import type { RawPayloadComponentExport } from "../../../../types/PayloadComponentExport";
import { clientComponentPath } from "../../../shared/utils/componentPath";

export class TranslateFieldControlExport implements RawPayloadComponentExport {
  path = clientComponentPath("widgets/translate-field-control/ui/TranslateFieldControl");
}

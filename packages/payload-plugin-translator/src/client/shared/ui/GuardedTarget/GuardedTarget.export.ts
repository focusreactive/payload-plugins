import type { GuardedTargetSource } from "../../../../types/GuardedTargetSource.types.js";
import type { RawPayloadComponentExport } from "../../../../types/PayloadComponentExport.js";
import { clientComponentPath } from "../../utils/componentPath.js";

export class GuardedTargetExport implements RawPayloadComponentExport {
  path = clientComponentPath("shared/ui/GuardedTarget/GuardedTarget.server");
  serverProps: GuardedTargetSource;

  constructor(source: GuardedTargetSource) {
    this.serverProps = source;
  }
}

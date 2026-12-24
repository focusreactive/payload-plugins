import type { GuardedTargetSource } from "../../../../types/GuardedTargetSource.types";
import type { RawPayloadComponentExport } from "../../../../types/PayloadComponentExport";
import { clientComponentPath } from "../../utils/componentPath";

export class GuardedTargetExport implements RawPayloadComponentExport {
  path = clientComponentPath("shared/ui/GuardedTarget/GuardedTarget.server");
  serverProps: GuardedTargetSource;

  constructor(source: GuardedTargetSource) {
    this.serverProps = source;
  }
}

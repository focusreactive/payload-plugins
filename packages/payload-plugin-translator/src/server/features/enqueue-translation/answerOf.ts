import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import type { EnqueueAssignment } from "../../modules/task-runner/types.js";
import { ServerResponse } from "../../shared/index.js";

import { toAssignmentOutputs, toGlobalAssignmentOutputs } from "./model.js";
import { idOf } from "./subject.js";
import type { Subject } from "./Subject.types.js";

type Outcome = {
  queued: number;
  refused: readonly DocumentAddress[];
  busy: readonly DocumentAddress[];
  assigned: EnqueueAssignment[] | undefined;
};

export const answerOf = (subject: Subject, outcome: Outcome): Response => {
  const { queued, refused, busy, assigned } = outcome;
  if (subject.kind === "global") {
    return ServerResponse.success({
      success: true,
      queued,
      ...(refused.length > 0 ? { refused: true } : {}),
      ...(busy.length > 0 ? { busy: true } : {}),
      ...(assigned ? { assignments: toGlobalAssignmentOutputs(assigned) } : {}),
    });
  }
  return ServerResponse.success({
    success: true,
    queued,
    ...(refused.length > 0 ? { refused: refused.map(idOf) } : {}),
    ...(busy.length > 0 ? { busy: busy.map(idOf) } : {}),
    ...(assigned ? { assignments: toAssignmentOutputs(assigned) } : {}),
  });
};

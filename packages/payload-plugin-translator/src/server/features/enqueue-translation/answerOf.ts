import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import type { AuthorisedWork } from "../../shared/access/authorised.js";
import type { EnqueueAssignment } from "../../modules/task-runner/types.js";
import { ServerResponse } from "../../shared/index.js";

import { toAssignmentOutputs, toGlobalAssignmentOutputs } from "./model.js";
import { idOf } from "./subject.js";
import type { Subject } from "./Subject.types.js";

type Outcome = {
  queued: number;
  refused: readonly DocumentAddress[];
  busy: readonly DocumentAddress[];
  upToDate: readonly AuthorisedWork[];
  assigned: EnqueueAssignment[] | undefined;
};

const toUpToDateOutputs = (left: readonly AuthorisedWork[]) => {
  return left.map((work) => ({ collection_id: idOf(work.document), target_lng: work.targetLng }));
};

export const answerOf = (subject: Subject, outcome: Outcome): Response => {
  const { queued, refused, busy, upToDate, assigned } = outcome;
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
    ...(upToDate.length > 0 ? { up_to_date: toUpToDateOutputs(upToDate) } : {}),
    ...(assigned ? { assignments: toAssignmentOutputs(assigned) } : {}),
  });
};

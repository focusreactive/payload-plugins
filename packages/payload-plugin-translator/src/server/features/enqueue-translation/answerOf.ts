import type { DocumentAddress } from "../../../core/domain/document-address/index";
import type { AuthorisedWork } from "../../shared/access/authorised";
import type { EnqueueAssignment } from "../../modules/task-runner/types";
import { ServerResponse } from "../../shared/index";

import { toAssignmentOutputs, toGlobalAssignmentOutputs } from "./model";
import { idOf } from "./subject";
import type { Subject } from "./Subject.types";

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

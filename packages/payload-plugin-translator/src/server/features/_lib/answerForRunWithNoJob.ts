import { storedKeyOf, type DocumentAddress } from "../../../core/domain/document-address/index.js";
import { ServerResponse } from "../../shared/http/ServerResponse.js";
import {
  documentRunStatusOf,
  reportedRuns,
  type RunRecordStore,
} from "../../modules/runs/index.js";

const LOST_JOB = "This run has lost its job — cancel it, then start the translation again.";
const NO_RETRY = "This run can no longer be retried — start the translation again.";

export async function answerForRunWithNoJob(
  runs: RunRecordStore,
  address: DocumentAddress,
  handle: string
): Promise<Response> {
  const rows = await runs.findByDocument(storedKeyOf(address));
  const mine = rows.filter((row) => row.handle === handle);
  if (mine.length === 0) return ServerResponse.notFound("No run found for this document");

  const status = documentRunStatusOf(reportedRuns(mine));
  if (status === "queued") return ServerResponse.conflict(LOST_JOB);
  const movedOn = status === "running" || status === null;
  if (movedOn) return ServerResponse.noContent();
  return ServerResponse.conflict(NO_RETRY);
}

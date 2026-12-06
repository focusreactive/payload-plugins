import type { TaskInput } from "../server/modules/task-runner/types.js";
import type { AuthorisedHandle, AuthorisedWork } from "../server/shared/access/authorised.js";
import { DEFAULT_LIST_POLICY } from "../core/domain/row-pairing/index.js";

const SLUG = "posts";

const asWork = (task: TaskInput): AuthorisedWork => task as AuthorisedWork;
export const asHandle = (handle: string): AuthorisedHandle => handle as AuthorisedHandle;

export const input = (collectionId: string, targetLng: string): AuthorisedWork =>
  asWork({
    lists: DEFAULT_LIST_POLICY,
    collectionSlug: SLUG,
    collectionId,
    sourceLng: "en",
    targetLng,
    publishOnTranslation: false,
  });

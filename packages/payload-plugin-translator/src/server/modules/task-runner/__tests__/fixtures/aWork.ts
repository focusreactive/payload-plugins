import { DEFAULT_LIST_POLICY } from "../../../../../core/domain/row-pairing/index";
import { authorisedByTheSave, type AuthorisedWork } from "../../../../shared/access/authorised";
import type { Requester } from "../../../../shared/payload/RequestScope.shapes";
import type { TaskInput } from "../../types";

export const aWork = (
  overrides: Partial<TaskInput> = {},
  requester: Requester | null = null
): AuthorisedWork => {
  return authorisedByTheSave(
    [
      {
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: "posts", id: "doc-123" },
        sourceLng: "en",
        targetLng: "de",
        publishOnTranslation: false,
        ...overrides,
      },
    ],
    requester
  )[0];
};

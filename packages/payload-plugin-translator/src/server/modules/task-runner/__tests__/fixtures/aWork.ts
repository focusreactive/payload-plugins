import type { CollectionSlug } from "payload";

import { DEFAULT_LIST_POLICY } from "../../../../../core/domain/row-pairing/index.js";
import { authorisedByTheSave, type AuthorisedWork } from "../../../../shared/access/authorised.js";
import type { Requester } from "../../../../shared/payload/RequestScope.shapes.js";
import type { TaskInput } from "../../types.js";

export const aWork = (
  overrides: Partial<TaskInput> = {},
  requester: Requester | null = null
): AuthorisedWork => {
  return authorisedByTheSave(
    [
      {
        lists: DEFAULT_LIST_POLICY,
        collectionSlug: "posts" as CollectionSlug,
        collectionId: "doc-123",
        sourceLng: "en",
        targetLng: "de",
        publishOnTranslation: false,
        ...overrides,
      },
    ],
    requester
  )[0];
};

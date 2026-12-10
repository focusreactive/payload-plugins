import {
  authorisedByTheSave,
  type AuthorisedHandle,
  type AuthorisedWork,
} from "../server/shared/access/authorised.js";
import { DEFAULT_LIST_POLICY } from "../core/domain/row-pairing/index.js";

const SLUG = "posts";

export const asHandle = (handle: string): AuthorisedHandle => handle as AuthorisedHandle;

export const input = (collectionId: string, targetLng: string): AuthorisedWork =>
  authorisedByTheSave(
    [
      {
        lists: DEFAULT_LIST_POLICY,
        document: { kind: "collection", collection: SLUG, id: collectionId },
        sourceLng: "en",
        targetLng,
        publishOnTranslation: false,
      },
    ],
    null
  )[0];

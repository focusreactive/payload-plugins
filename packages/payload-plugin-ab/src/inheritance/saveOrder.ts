import type { PayloadRequest } from "payload";

import { isInAnyCascade } from "../experiment/context";
import { type DocumentId, requestNote } from "../utils/requestNotes";

const ownSaves = requestNote<{ missedOriginal: boolean }>("abOwnSave");
const copies = requestNote<Promise<unknown>>("abCopyFromOriginal");

/** A project can save a page and its variant side by side in one request, where two writes of the variant at once would fail on Postgres. */
export const startOwnSave = async (req: PayloadRequest, collection: string, id: DocumentId) => {
  // A save made inside a write of the plugin does not wait, because that write waits for it.
  if (!isInAnyCascade(req)) await copies.read(req, collection, id)?.catch(() => null);
  ownSaves.save(req, collection, id, { missedOriginal: false });
};

/** Skips a variant that is being saved itself: it takes the values of its original at the end of that save. */
export const copyToVariant = async (
  req: PayloadRequest,
  collection: string,
  id: DocumentId,
  copy: () => Promise<unknown>
) => {
  const ownSave = ownSaves.read(req, collection, id);
  if (ownSave) {
    ownSave.missedOriginal = true;
    return;
  }
  const previous = copies.read(req, collection, id);
  const current = (async () => {
    await previous?.catch(() => null);
    await copy();
  })();
  copies.save(req, collection, id, current);
  await current;
};

export const finishOwnSave = async (
  req: PayloadRequest,
  collection: string,
  id: DocumentId,
  takeFromOriginal: () => Promise<unknown>
) => {
  const ownSave = ownSaves.read(req, collection, id) ?? { missedOriginal: false };
  try {
    do {
      ownSave.missedOriginal = false;
      await takeFromOriginal();
    } while (ownSave.missedOriginal);
  } finally {
    ownSaves.take(req, collection, id);
  }
};

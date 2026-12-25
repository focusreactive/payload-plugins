import { caller } from "@focus-reactive/payload-plugin-guard";
import { NotFound, type PayloadRequest, type Where } from "payload";

const PREFERENCES = "payload-preferences";

export const ownPreferences = async (
  req: PayloadRequest,
  { where, sort, limit }: { where: Where; sort?: string | string[]; limit: number }
) => {
  const { user } = req;
  if (!user?.collection) {
    return [];
  }
  const { docs } = await caller(req).find({
    collection: PREFERENCES,
    depth: 0,
    limit,
    pagination: false,
    sort,
    where: {
      and: [
        where,
        { "user.relationTo": { equals: user.collection } },
        { "user.value": { equals: user.id } },
      ],
    },
  });
  return docs;
};

export const createPreference = async (req: PayloadRequest, key: string, value: object) =>
  caller(req).create({
    collection: PREFERENCES,
    data: {
      key,
      user: { relationTo: req.user?.collection, value: req.user?.id },
      value,
    } as never,
  });

export const updatePreference = async (
  req: PayloadRequest,
  id: string | number,
  value: Record<string, unknown>
) => caller(req).update({ collection: PREFERENCES, id, data: { value } });

export const deletePreference = async (req: PayloadRequest, id: string | number) => {
  try {
    await caller(req).delete({ collection: PREFERENCES, id });
  } catch (error) {
    // Another tab saving at the same time has already removed this row.
    if (!(error instanceof NotFound)) {
      throw error;
    }
  }
};

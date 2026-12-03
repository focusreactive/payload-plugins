import type { PayloadRequest } from "payload";

import { pickSoleId } from "@/lib/utils/pickSoleId";

export async function getSoleRelationId(
  req: PayloadRequest,
  collection: "header" | "footer"
): Promise<string | number | null> {
  const { docs } = await req.payload.find({
    collection,
    depth: 0,
    limit: 2,
    overrideAccess: false,
    req,
  });

  return pickSoleId(docs);
}

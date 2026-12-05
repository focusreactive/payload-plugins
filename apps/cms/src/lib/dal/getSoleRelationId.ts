import { system } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";

import { pickSoleId } from "@/lib/utils/pickSoleId";

export async function getSoleRelationId(
  req: PayloadRequest,
  collection: "header" | "footer"
): Promise<string | number | null> {
  const { docs } = await system(
    req,
    "find whether exactly one header or footer exists, to preselect it on a new page",
    [collection]
  ).find({ collection, limit: 2 });

  return pickSoleId(docs);
}

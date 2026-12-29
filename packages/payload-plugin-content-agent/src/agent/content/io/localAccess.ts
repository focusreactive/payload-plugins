import type { DocFields, DocId, PayloadDoc } from "../../../borders.js";
import type { DocResult, DocTarget } from "../documentIo.js";
import type { IoContext } from "./context.js";

/**
 * A write of the Local API as the person may make it. Payload checks the access rules of the write
 * itself, but it drops a closed field and says nothing, and it can lose a value that the person
 * does not see. `save` gets the data without closed changes and with every hidden value.
 */
export async function writeLocal(
  { access }: IoContext,
  { operation, target }: { operation: "create" | "update"; target: DocTarget },
  write: { id?: DocId; locale?: string; data: DocFields },
  save: (data: DocFields) => Promise<PayloadDoc>
): Promise<DocResult> {
  const fitted = access
    ? await access.fitWrite(operation, target, write)
    : { data: write.data, leftOut: [] };

  if ("refused" in fitted) return { error: fitted.refused };

  try {
    const doc = await save(fitted.data);

    if (fitted.leftOut.length) access?.noteSaved(target, { ...write, id: doc.id }, doc);

    return { doc };
  } catch (err) {
    const refused = await access?.writeRefusal(operation, target, { ...write, data: fitted.data });

    if (refused) return { error: refused };
    throw err;
  }
}

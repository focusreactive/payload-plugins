import type { GlobalSlug, PayloadRequest } from "payload";

// A write takes the row lock of the database; the Local API would write back the value it read before it had to wait.
export const lockGlobal = async (req: PayloadRequest, slug: string): Promise<void> => {
  // security-allow payload-db: touches only the date of a global that the calling plugin may write
  const { db } = req.payload;
  await db.updateGlobal({
    slug: slug as GlobalSlug,
    data: { updatedAt: new Date().toISOString() },
    req,
    returning: false,
  });
};

import type { Payload } from "payload";

export const findTenant = async (payload: Payload, slug: string) => {
  const { docs } = await payload.find({
    collection: "tenants",
    limit: 1,
    overrideAccess: false,
    where: { slug: { equals: slug } },
  });
  return docs[0];
};

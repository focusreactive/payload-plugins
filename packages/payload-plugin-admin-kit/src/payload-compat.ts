import { headers } from "next/headers";
import { createLocalReq, type Payload, type PayloadRequest, type TypedUser } from "payload";
import { PREFERENCE_KEYS } from "payload/shared";
import { cache } from "react";

export { DefaultNav } from "@payloadcms/next/rsc";
export { NavHamburger } from "@payloadcms/next/client";
export { Logout } from "@payloadcms/ui";
export { EntityType, groupNavItems } from "@payloadcms/ui/shared";
export { formatAdminURL, PREFERENCE_KEYS } from "payload/shared";

export const viewerReq = async ({
  payload,
  user,
  locale,
}: {
  payload: Payload;
  user: TypedUser;
  locale?: string;
}): Promise<PayloadRequest> =>
  createLocalReq({ user, locale, req: { headers: new Headers(await headers()) } }, payload);

type NavPreferences = { groups?: Record<string, { open?: boolean }>; open?: boolean };

export const getNavPrefs = cache(
  async (req: PayloadRequest | undefined): Promise<NavPreferences | null | undefined> => {
    if (!req?.user?.collection) {
      return null;
    }
    const result = await req.payload.find({
      collection: "payload-preferences",
      depth: 0,
      limit: 1,
      pagination: false,
      req,
      where: {
        and: [
          { key: { equals: PREFERENCE_KEYS.NAV } },
          { "user.relationTo": { equals: req.user.collection } },
          { "user.value": { equals: req.user.id } },
        ],
      },
    });
    return result.docs[0]?.value as NavPreferences | undefined;
  }
);

export const listPreset = async (
  req: PayloadRequest,
  collection: string
): Promise<string | number | undefined> => {
  if (!req.user?.collection) {
    return undefined;
  }
  const result = await req.payload.find({
    collection: "payload-preferences",
    depth: 0,
    limit: 1,
    pagination: false,
    req,
    where: {
      and: [
        { key: { equals: `collection-${collection}` } },
        { "user.relationTo": { equals: req.user.collection } },
        { "user.value": { equals: req.user.id } },
      ],
    },
  });
  return (result.docs[0]?.value as { preset?: string | number } | undefined)?.preset;
};

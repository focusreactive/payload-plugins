import { caller } from "@focus-reactive/payload-plugin-guard";
import { headers } from "next/headers";
import type { I18nClient } from "@payloadcms/translations";
import {
  createLocalReq,
  type Payload,
  type PayloadRequest,
  type SanitizedPermissions,
  type ServerProps,
  type TypedUser,
  type VisibleEntities,
} from "payload";
import { PREFERENCE_KEYS } from "payload/shared";
import { cache } from "react";

export { DefaultNav } from "@payloadcms/next/rsc";
export { NavHamburger } from "@payloadcms/next/client";
export { Logout } from "@payloadcms/ui";
export { EntityType, groupNavItems } from "@payloadcms/ui/shared";
export { formatAdminURL, PREFERENCE_KEYS } from "payload/shared";

export type ActionProps = Pick<ServerProps, "locale"> & {
  i18n: I18nClient;
  payload: Payload;
  permissions?: SanitizedPermissions;
  req?: PayloadRequest;
  user?: TypedUser | null;
  visibleEntities?: VisibleEntities;
};

export const viewerReq = async ({
  req,
  payload,
  user,
  locale,
}: {
  req?: PayloadRequest;
  payload: Payload;
  user: TypedUser;
  locale?: string;
}): Promise<PayloadRequest> =>
  req ??
  (await createLocalReq({ user, locale, req: { headers: new Headers(await headers()) } }, payload));

type NavPreferences = { groups?: Record<string, { open?: boolean }>; open?: boolean };

export const getNavPrefs = cache(
  async (req: PayloadRequest | undefined): Promise<NavPreferences | null | undefined> => {
    if (!req?.user?.collection) {
      return null;
    }
    const result = await caller(req).find({
      collection: "payload-preferences",
      depth: 0,
      limit: 1,
      pagination: false,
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
  const result = await caller(req).find({
    collection: "payload-preferences",
    depth: 0,
    limit: 1,
    pagination: false,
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

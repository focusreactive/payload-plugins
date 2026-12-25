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

import { ownPreferences } from "./preferences";

export { DefaultNav } from "@payloadcms/next/rsc";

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

const preferenceValue = async (req: PayloadRequest, key: string): Promise<unknown> => {
  const [row] = await ownPreferences(req, { limit: 1, where: { key: { equals: key } } });
  return row?.value;
};

export const startsCollapsed = async (req: PayloadRequest): Promise<boolean> => {
  const value = (await preferenceValue(req, PREFERENCE_KEYS.NAV)) as { open?: boolean } | undefined;
  return value?.open === false;
};

export const listPreset = async (
  req: PayloadRequest,
  collection: string
): Promise<string | number | undefined> => {
  const value = (await preferenceValue(req, `collection-${collection}`)) as
    | { preset?: string | number }
    | undefined;
  return value?.preset;
};

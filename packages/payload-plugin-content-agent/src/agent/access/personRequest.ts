import { createLocalReq, type PayloadRequest } from "payload";
import type { DocId, Payload, PayloadUser } from "../../borders.js";

/** The person who chats, with the request that they sent. */
export interface Requester {
  payload: Payload;
  user: PayloadUser;
  /** Without it a rule sees a request of the Local API, with no headers. */
  req?: PayloadRequest;
  /** Past the access rules: for the init scan, which describes the site and not a person. */
  siteRights?: boolean;
}

// The rules and hooks of a site read these. The rest of the request belongs to one operation, for
// example its transaction and its locale, and operations of one chat request run at the same time.
const copyOf = ({ headers, payloadAPI, context, url, host }: PayloadRequest) =>
  ({
    headers,
    payloadAPI,
    context: { ...context },
    url,
    host,
  }) as PayloadRequest;

/** The options with which a call of the Local API runs as the person. */
export const localOptions = ({ user, req, siteRights = false }: Omit<Requester, "payload">) => ({
  overrideAccess: siteRights,
  user,
  ...(req ? { req: copyOf(req) } : {}),
});

/** The id as the database stores it: the rules and hooks of a site compare it by its type. */
export function storedId<Id extends DocId | undefined>(
  payload: Payload,
  collection: string | undefined,
  id: Id
): Id | number {
  // security-allow payload-db: reads only the id type of the adapter, it runs no query
  if (typeof id !== "string" || payload.db?.defaultIDType !== "number") return id;
  if (!collection || payload.collections?.[collection]?.customIDType === "text") return id;

  return /^\d+$/u.test(id) ? Number(id) : id;
}

/** The request that an access rule gets when the plugin asks it. */
export const requestFor = (
  { payload, user, req }: Requester,
  locale?: string
): Promise<PayloadRequest> =>
  createLocalReq(
    { user, ...(req ? { req: copyOf(req) } : {}), ...(locale ? { locale } : {}) },
    payload
  );

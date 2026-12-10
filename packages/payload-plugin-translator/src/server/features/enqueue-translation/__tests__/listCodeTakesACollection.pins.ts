import type { Payload } from "payload";

import type { GlobalAddress } from "../../../../core/domain/document-address/DocumentAddress.types.js";
import { localesHoldingNothing } from "../localesHoldingNothing.js";

declare const payload: Payload;
declare const header: GlobalAddress;

void localesHoldingNothing({
  payload,
  // @ts-expect-error list and bulk code names a collection, so a global's address does not reach it
  collectionSlug: header,
  ids: [],
  scopes: new Map(),
  config: { canHoldText: () => false, holdsText: () => false },
});

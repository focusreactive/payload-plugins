import type { PayloadRequest } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import { ServerResponse } from "../../shared/http/ServerResponse.js";

type ParsedAddress<Address> =
  | { success: true; data: Address; error?: undefined }
  | { success: false; error: { issues: unknown[] }; data?: undefined };

type RouteAddress<Address extends DocumentAddress> =
  | { parsed: true; address: Address }
  | { parsed: false; refusal: Response };

export function routeAddress<Address extends DocumentAddress>(
  req: PayloadRequest,
  schema: { safeParse(params: unknown): ParsedAddress<Address> }
): RouteAddress<Address> {
  const result = schema.safeParse(req.routeParams);
  if (!result.success) {
    return { parsed: false, refusal: ServerResponse.validationError(result.error.issues) };
  }
  return { parsed: true, address: result.data };
}

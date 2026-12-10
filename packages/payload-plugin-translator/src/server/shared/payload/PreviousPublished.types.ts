import type { Payload } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index.js";
import type { LocaleCode } from "../../../types/wire/primitives.js";

import type { RequestScope } from "./RequestScope.shapes.js";

export type PreviousPublishedAsk = {
  payload: Payload;
  document: DocumentAddress;
  locale: LocaleCode;
  scope: RequestScope;
};

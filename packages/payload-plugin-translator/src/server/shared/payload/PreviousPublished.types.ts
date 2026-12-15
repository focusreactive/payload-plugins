import type { Payload } from "payload";

import type { DocumentAddress } from "../../../core/domain/document-address/index";
import type { LocaleCode } from "../../../types/wire/primitives";

import type { RequestScope } from "./RequestScope.shapes";

export type PreviousPublishedAsk = {
  payload: Payload;
  document: DocumentAddress;
  locale: LocaleCode;
  scope: RequestScope;
};

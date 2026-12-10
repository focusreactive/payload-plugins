import type { DocumentAddress as CoreAddress } from "../../../../core/domain/document-address/index.js";
import type { DocumentAddress as ClientAddress } from "../model/DocumentAddress.types.js";

type Mutually<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;

const bothWays: Mutually<ClientAddress, CoreAddress> = true;
void bothWays;

declare const fromClient: ClientAddress;
declare const fromCore: CoreAddress;

export const takenByCore: CoreAddress = fromClient;
export const takenByClient: ClientAddress = fromCore;

// @ts-expect-error a field the other side lacks breaks the pin
export const extraField: ClientAddress = { kind: "global", global: "header", extra: 1 };

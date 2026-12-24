import type { DocumentAddress } from "./DocumentAddress.types";
import { storedKeyOf } from "./documentKey";

const SEPARATOR_NO_IDENTIFIER_CARRIES = "\u0000";

export function documentKeyText(address: DocumentAddress): string {
  const { slug, id } = storedKeyOf(address);
  return `${slug}${SEPARATOR_NO_IDENTIFIER_CARRIES}${id}`;
}

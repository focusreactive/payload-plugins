import type { DocumentAddress } from "./DocumentAddress.types.js";
import { storedKeyOf } from "./documentKey.js";

const SEPARATOR_NO_IDENTIFIER_CARRIES = "\u0000";

export function documentKeyText(address: DocumentAddress): string {
  const { slug, id } = storedKeyOf(address);
  return `${slug}${SEPARATOR_NO_IDENTIFIER_CARRIES}${id}`;
}

import { AB_VARIANT_OF_FIELD } from "../constants";

export const isVariant = (doc: Record<string, unknown>) => Boolean(doc[AB_VARIANT_OF_FIELD]);

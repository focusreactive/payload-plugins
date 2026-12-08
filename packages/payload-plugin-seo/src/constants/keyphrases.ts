import { GUARD_NAME } from "./guard";

export const KEYPHRASES_COLLECTION_SLUG = "seo-keyphrases";
export const KEYPHRASES_PATH = "/keyphrases";
export const KEYPHRASE_USAGE_PATH = "/keyphrase-usage";
export const KEYPHRASES_ENDPOINT_PATH = `/${GUARD_NAME}${KEYPHRASES_PATH}`;
export const KEYPHRASE_USAGE_ENDPOINT_PATH = `/${GUARD_NAME}${KEYPHRASE_USAGE_PATH}`;
export const KEYPHRASE_SAVE_DELAY_MS = 800;
export const MAX_KEYPHRASE_LENGTH = 100;
export const MAX_SYNONYMS = 10;
export const MAX_SYNONYM_LENGTH = 100;
export const DEFAULT_KEYPHRASE_INDEX = true;
export const MAX_IDS_PER_QUERY = 500;
export const MAX_LOCALE_LENGTH = 20;
export const MAX_DOC_ID_LENGTH = 64;
export const MAX_TOOL_CONTENT_CHARS = 200_000;

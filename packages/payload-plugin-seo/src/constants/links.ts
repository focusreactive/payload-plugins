import { GUARD_NAME } from "./guard";

export const LINK_SUGGESTIONS_PATH = "/link-suggestions";
export const LINK_SUGGESTIONS_ENDPOINT_PATH = `/${GUARD_NAME}${LINK_SUGGESTIONS_PATH}`;
export const MAX_LINK_SUGGESTIONS = 10;
export const LINK_SNIPPET_RADIUS = 60;
export const MAX_LINK_TEXT_CHARS = 100_000;
export const MAX_LINKED_HREFS = 500;
export const MAX_LINKED_DOCS = 500;
export const MAX_LINKED_HREF_LENGTH = 2048;
export const LINK_RESOLVE_BATCH_SIZE = MAX_LINK_SUGGESTIONS * 2;
export const MAX_RESOLVED_LINK_CANDIDATES = 300;
export const LINK_SOURCE_PAGE_SIZE = 500;
export const MAX_LINK_REQUEST_BYTES = 2 * 1024 * 1024;

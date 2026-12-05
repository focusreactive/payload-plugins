import { GUARD_NAME } from "./guard";

export const GENERATE_PATH = "/generate";
export const GENERATE_ENDPOINT_PATH = `/${GUARD_NAME}${GENERATE_PATH}`;
export const DEFAULT_MODEL = "gpt-4o-mini";
export const DEFAULT_MAX_CONTENT_CHARS = 6000;
export const MAX_GENERATE_REQUEST_BYTES = 1024 * 1024;
export const MAX_GENERATE_LENGTH = 2000;
export const GENERATE_WINDOW_MS = 60_000;
export const MAX_GENERATIONS_PER_WINDOW = 20;
export const OPENAI_HOST = "api.openai.com";
export const GENERATE_TIMEOUT_MS = 30_000;

export const AVG_GLYPH_PX = 8.5;

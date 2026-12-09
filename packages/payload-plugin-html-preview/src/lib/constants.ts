// What the frame posts when an editor clicks a marked block or scrolls, and what the admin posts
// back to it when a field is focused.
export const PREVIEW_MESSAGE = "payload-preview-edit";
export const PLUGIN_NAME = "html-preview";
export const PAGE_PATH = "/page";
export const RENDER_PATH = "/render";
export const ASSET_PATH = "/asset";
// The plugin's own scripts and styles for the frame.
export const FRAME_PATH = "/frame";
export const SITE_TIMEOUT_MS = 30_000;
export const ASSET_TOKEN_TTL_MS = 60 * 60 * 1000;
export const MAX_FORM_BYTES = 2 * 1024 * 1024;
export const MAX_ID_LENGTH = 128;
// Scripts run, but the page keeps an opaque origin: it never acts as the CMS.
export const FRAME_SANDBOX = "allow-scripts";
export const MAX_ASSET_BYTES = 64 * 1024 * 1024;
export const MAX_ID_LIST = 500;

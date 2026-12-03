// What the frame posts when an editor clicks a marked block or scrolls, and what the admin posts
// back to it when a field is focused.
export const PREVIEW_MESSAGE = "payload-preview-edit";
export const PLUGIN_NAME = "html-preview";
// A document's saved page: /api/html-preview/page/pages/12.
export const PAGE_PATH = "/page";
// The page rendered from the editor's unsaved form data.
export const RENDER_PATH = "/render";
// The page's own files, fetched from the site: /api/html-preview/asset/<token>/css/app.css.
export const ASSET_PATH = "/asset";
// The plugin's own scripts and styles for the frame.
export const FRAME_PATH = "/frame";
export const SITE_TIMEOUT_MS = 30_000;
export const ASSET_TOKEN_TTL_MS = 60 * 60 * 1000;
export const MAX_FORM_BYTES = 2 * 1024 * 1024;
export const MAX_ID_LENGTH = 128;
// Scripts run, but the page keeps an opaque origin: it never acts as the CMS.
export const FRAME_SANDBOX = "allow-scripts";

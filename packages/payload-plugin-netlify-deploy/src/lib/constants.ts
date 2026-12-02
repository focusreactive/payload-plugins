export const PLUGIN_NAME = "netlify-deploy";

export const NETLIFY_HOST = "api.netlify.com";
export const NETLIFY_API = `https://${NETLIFY_HOST}/api/v1`;

// The socket netlify-cli's `logs:deploy` reads: it replays a deploy's log from the start, then
// streams it while the build runs.
export const LOG_SOCKET = "wss://socketeer.services.netlify.com/build/logs";

export const REQUEST_TIMEOUT_MS = 10_000;

// How long a log read waits: the socket never says "that was everything so far", so a pause this
// long after the last line ends it, and the cap ends a read that keeps streaming.
export const LOG_QUIET_MS = 800;
export const LOG_MAX_MS = 6000;
export const LOG_MAX_LINES = 500;

// Netlify drops a title passed to its builds API, so the panel tells its own builds by the record
// in BUILDS_SLUG instead; the title carries nothing about the user.
export const BUILD_TITLE = "Payload";

export const LOCKS_SLUG = "netlify-deploy-locks";
export const BUILDS_SLUG = "netlify-deploy-builds";
export const START_LOCK_MS = 30_000;

export const DEPLOY_ID = /^[0-9a-f]{24}$/u;

export const BUTTON_COMPONENT = "@focus-reactive/payload-plugin-netlify-deploy/client#DeployButton";

export const CAPABILITIES = ["viewStatus", "viewLog", "build", "discard", "publish"] as const;

// Netlify's states for a deploy that is not finished yet; the first two are waiting for a builder.
export const QUEUED_STATES = ["new", "pending_review", "accepted", "enqueued"];
export const BUILDING_STATES = [
  "building",
  "uploading",
  "uploaded",
  "preparing",
  "prepared",
  "processing",
  "processed",
  "retrying",
];

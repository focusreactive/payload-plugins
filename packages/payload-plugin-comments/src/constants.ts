export const DEFAULT_COLLECTION_SLUG = "comments";
export const COMMENTS_DRAWER_BASE_SLUG = "comments-panel";

export const DELETE_MODAL_SLUG_PREFIX = "comments-delete-";

export const PLUGIN_NAME = "payload-plugin-comments";
export const PACKAGE_NAME = "@focus-reactive/payload-plugin-comments";

export const USERNAME_DEFAULT_FIELD_PATH = "name";
export const FALLBACK_USERNAME = "Unknown user";
export const FALLBACK_DELETED_USERNAME = "Deleted user";

export const EXCLUDED_ADMIN_ROUTES = ["/admin/account", "/admin/create-first-user"];

export const REFETCH_INTERVAL = 15000;

export const DRAWER_OPENING_TIME = 350;

export const COMMENT_READS_COLLECTION_SLUG = "comment-reads";
export const UNREAD_COUNT_REFETCH_INTERVAL = 30000;
export const READ_DWELL_MS = 600;
export const READ_OBSERVER_THRESHOLD = 0.5;
export const UNREAD_BADGE_CAP = 9;

export const GUARD_NAME = "comments-plugin";

export const COMMENTS_ENDPOINT_PATHS = {
  list: "/list",
  create: "/create",
  delete: "/delete",
  resolve: "/resolve",
  markRead: "/mark-read",
  unreadMentionsCount: "/unread-mentions-count",
  mentionableUsers: "/mentionable-users",
  documentTitles: "/document-titles",
  fieldLabels: "/field-labels",
  capabilities: "/capabilities",
} as const;

export const MAX_COMMENT_LENGTH = 5000;
export const MAX_MENTIONS = 20;
export const MAX_FIELD_PATH_LENGTH = 500;
export const MAX_REQUESTED_TARGETS = 200;
export const LIST_LIMIT = 200;
export const MENTIONABLE_USERS_LIMIT = 200;
export const CASCADE_BATCH = 100;
export const COMMENT_WINDOW_MS = 60_000;
export const MAX_COMMENTS_PER_WINDOW = 30;
export const MENTION_EMAIL_WINDOW_MS = 3_600_000;
export const MAX_MENTION_EMAILS_PER_WINDOW = 50;
export const MAX_TRACKED_USERS = 10_000;

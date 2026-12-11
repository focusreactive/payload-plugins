/**
 * Payload's sanitizer deletes the keys it set to `false` (`utilities/sanitizePermissions.js`,
 * 3.90.1), so a refusal arrives as an absent key. `{ permission: true }` carries a `where` already
 * run against this document.
 */
export type Grant = boolean | { permission?: boolean };

export type DocPermissions = { read?: Grant; update?: Grant };

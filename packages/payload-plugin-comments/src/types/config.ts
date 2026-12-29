import type { CollectionConfig, Field, TypedUser } from "payload";
import type { Translations } from "../translations/types";

/**
 * Specify which field is used as the document title in the comments UI.
 * @example
 * {
 *   slug: "pages",
 *   titleField: "title"
 * }
 */
export interface CollectionEntry {
  slug: string;
  /** @default "id" */
  titleField?: string;
}

/**
 * Multi-tenancy configuration for the comments plugin.
 *
 * A comment belongs to the tenant of the document it is on. A user sees, writes
 * and mentions only within the tenants listed on their own user record.
 */
export interface TenantPluginConfig {
  /** Whether multi-tenancy support is active.
   * @default false
   */
  enabled?: boolean;
  /**
   * Slug of the Payload collection that represents tenants.
   * @default "tenants"
   */
  collectionSlug?: string;
  /**
   * Name of the relationship field on each commented collection that holds
   * the document's tenant.
   * @default "tenant"
   */
  documentTenantField?: string;
  /**
   * The array field on the admin user collection that lists a user's tenants,
   * as `@payloadcms/plugin-multi-tenant` creates it.
   * @default { arrayFieldName: "tenants", arrayTenantFieldName: "tenant" }
   */
  tenantsArrayField?: {
    arrayFieldName?: string;
    arrayTenantFieldName?: string;
  };
  /**
   * Users for whom this returns true act in every tenant, as in
   * `@payloadcms/plugin-multi-tenant`. Everyone else is limited to the tenants on their record.
   */
  userHasAccessToAllTenants?: (user: TypedUser) => boolean;
}

export type CommentsCapability = "view" | "comment" | "resolve" | "moderate";

/**
 * Configuration options for the `commentsPlugin`.
 * @example
 * commentsPlugin({
 *   collections: [
 *     {
 *       slug: "pages",
 *       titleField: "title"
 *     }
 *   ],
 *   globals: ["settings"],
 *   access: accessPolicy.plugins["comments-plugin"],
 *   tenant: {
 *     enabled: true,
 *     collectionSlug: "tenants",
 *     documentTenantField: "tenant"
 *   },
 * })
 */
export interface CommentsPluginConfig {
  /** Set to `false` to turn off the endpoints and the admin UI; the plugin's collections stay.
   * @default true
   */
  enabled?: boolean;
  /** Set to false to keep mentions in the admin without sending emails. Defaults to true. */
  mentionEmails?: boolean;
  /**
   * The collections whose documents can carry comments. Other collections get none.
   */
  collections: CollectionEntry[];
  /**
   * The globals that can carry comments. Other globals get none.
   * @default []
   */
  globals?: string[];
  /** Optional multi-tenancy settings. Omit if your project is single-tenant. */
  tenant?: TenantPluginConfig;
  /**
   * Additions to the generated `comments` collection: `admin` is merged, `hooks`
   * run after the plugin's own, `fields` are appended. Access comes only from the
   * project's access policy.
   */
  overrides?: Pick<CollectionConfig, "admin" | "hooks"> & {
    fields?: Field[];
  };
  /**
   * Translations for the comments UI per locale.
   *
   * The key is the locale code (e.g. `"en"`, `"fr"`, `"de"`).
   * The value is a partial object matching the comments translation namespace —
   * any keys you omit will fall back to the built-in English strings.
   *
   * @example
   * translations: {
   *   fr: {
   *     label: "Commentaires",
   *     add: "Ajouter un commentaire",
   *     filterOpen: "Ouverts",
   *     filterResolved: "Résolus",
   *     filterMentioned: "Me mentionnent",
   *   }
   * }
   */
  translations?: Translations;
  /**
   * Dot-notation path to the field on the admin user collection used as the
   * display name in the comments UI. It is the only user field the plugin sends
   * to the browser.
   * @default "name"
   * @example "firstName"
   * @example "profile.displayName"
   */
  usernameFieldPath?: string;
}

export interface CommentsPluginConfigStorage {
  collections?: string[];
  documentTitleFields?: Record<string, string>;
  globals?: string[];
  usernameFieldPath?: string;
}

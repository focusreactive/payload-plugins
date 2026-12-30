import type {
  Gate,
  Guard,
  GuardedPluginOptions,
  PanelHandlerArgs,
} from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, Config, TypedUser } from "payload";
import { USERNAME_DEFAULT_FIELD_PATH } from "../constants";
import type { CommentsCapability, CommentsPluginConfig } from "../types";
import { getDocumentTitleFields } from "../utils/config/getDocumentTitleFields";

export type CommentsOptions = GuardedPluginOptions<CommentsPluginConfig, CommentsCapability>;

export type PanelCall<I> = Pick<
  PanelHandlerArgs<I>,
  "caller" | "input" | "principal" | "req" | "system"
>;

export interface Tenancy {
  tenantsSlug: string;
  documentField: string;
  userTenantsPath: string;
  arrayFieldName: string;
  arrayTenantFieldName: string;
  hasAllTenants: (user: TypedUser) => boolean;
}

export interface CommentsServer {
  access: Record<CommentsCapability, Gate>;
  system: Guard<CommentsCapability>["system"];
  mentionEmails: boolean;
  usersSlug: CollectionSlug;
  usernameFieldPath: string;
  collections: ReadonlySet<string>;
  globals: ReadonlySet<string>;
  titleFields: ReadonlyMap<string, string>;
  tenancy: Tenancy | null;
}

export const adminUserSlugOf = (config: Config): string => {
  const slug =
    config.admin?.user ?? config.collections?.find((collection) => collection.auth)?.slug;
  if (!slug) {
    throw new Error("[comments-plugin] the config has no admin user collection");
  }
  return slug;
};

const tenancyOf = (tenant: CommentsPluginConfig["tenant"]): Tenancy | null => {
  if (!tenant?.enabled) {
    return null;
  }
  const arrayFieldName = tenant.tenantsArrayField?.arrayFieldName ?? "tenants";
  const arrayTenantFieldName = tenant.tenantsArrayField?.arrayTenantFieldName ?? "tenant";
  return {
    tenantsSlug: tenant.collectionSlug ?? "tenants",
    documentField: tenant.documentTenantField ?? "tenant",
    userTenantsPath: `${arrayFieldName}.${arrayTenantFieldName}`,
    arrayFieldName,
    arrayTenantFieldName,
    hasAllTenants: tenant.userHasAccessToAllTenants ?? (() => false),
  };
};

export const commentsServer = (
  config: Config,
  options: CommentsOptions,
  system: CommentsServer["system"]
): CommentsServer => ({
  access: options.access,
  mentionEmails: options.mentionEmails !== false,
  system,
  usersSlug: adminUserSlugOf(config) as CollectionSlug,
  usernameFieldPath: options.usernameFieldPath || USERNAME_DEFAULT_FIELD_PATH,
  collections: new Set(options.collections.map((entry) => entry.slug)),
  globals: new Set(options.globals),
  titleFields: new Map(Object.entries(getDocumentTitleFields(options.collections))),
  tenancy: tenancyOf(options.tenant),
});

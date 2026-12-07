import {
  type AccessPolicy,
  and,
  anyone,
  defineAccessPolicy,
  filter,
  gate,
  nobody,
  not,
  or,
} from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest, TypedUser } from "payload";

import type { Config, User } from "./payload-types";

type Role = NonNullable<User["roles"]>[number];

const demoUserOf = (user: TypedUser | null | undefined): User | undefined =>
  user?.collection === "users" ? user : undefined;

const hasRole = (user: TypedUser | null | undefined, ...roles: Role[]) =>
  (demoUserOf(user)?.roles ?? []).some((role) => roles.includes(role));

export const seesAllTenants = (user: TypedUser | null | undefined) => hasRole(user, "admin");

const tenantIdsOf = (req: PayloadRequest) =>
  (demoUserOf(req.user)?.tenants ?? []).map(({ tenant }) =>
    typeof tenant === "object" ? tenant.id : tenant
  );

const isAdmin = gate(({ req }) => hasRole(req.user, "admin"));
const isStaff = gate(({ req }) => hasRole(req.user, "admin", "editor"));
const ownAccount = filter(({ req }) =>
  demoUserOf(req.user) ? { id: { equals: req.user?.id } } : false
);
const ownTenants = filter(({ req }) => {
  const tenants = tenantIdsOf(req);
  return tenants.length > 0 ? { tenant: { in: tenants } } : false;
});
const published = filter(() => ({ _status: { equals: "published" } }));

const tenantPages = or(isAdmin, and(isStaff, ownTenants));

export const accessPolicy = defineAccessPolicy({
  collections: {
    users: {
      create: isAdmin,
      read: or(isAdmin, and(isStaff, ownAccount)),
      update: or(isAdmin, and(isStaff, ownAccount)),
      delete: isAdmin,
      readVersions: isAdmin,
      unlock: isAdmin,
      admin: isStaff,
      fields: {
        roles: { create: isAdmin, update: isAdmin },
        tenants: { create: isAdmin, update: isAdmin },
      },
    },
    // The public site lists every tenant by name and slug.
    tenants: { create: isAdmin, read: anyone, update: isAdmin, delete: isAdmin },
    pages: {
      create: isStaff,
      read: or(tenantPages, and(not(isStaff), published)),
      update: tenantPages,
      delete: tenantPages,
      readVersions: tenantPages,
      unlock: tenantPages,
      fields: { tenant: { create: isStaff, update: isStaff } },
    },
    "payload-kv": "payload-default",
    "payload-locked-documents": "payload-default",
    "payload-preferences": "payload-default",
    "payload-migrations": { create: nobody, read: isAdmin, update: nobody, delete: nobody },
  },
  globals: {},
  jobs: { run: isAdmin, queue: isAdmin, cancel: isAdmin },
  plugins: {
    "visual-editing": { preview: isStaff, editInline: isStaff },
  },
}) satisfies AccessPolicy<Config>;

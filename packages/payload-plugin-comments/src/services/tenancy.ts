import type { TypedUser, Where } from "payload";
import type { CommentsServer } from "./context";

export type TenantId = number | string;

export type Scope = { all: true } | { all: false; tenants: readonly TenantId[] };

export const relationId = (value: unknown): TenantId | null => {
  if (typeof value === "number" || (typeof value === "string" && value !== "")) {
    return value;
  }
  if (typeof value === "object" && value !== null && "id" in value) {
    return relationId((value as { id: unknown }).id);
  }
  return null;
};

export const scopeOf = ({ tenancy }: CommentsServer, user: TypedUser): Scope | null => {
  if (!tenancy) {
    return null;
  }
  if (tenancy.hasAllTenants(user)) {
    return { all: true };
  }
  const rows = (user as Record<string, unknown>)[tenancy.arrayFieldName];
  const tenants = (Array.isArray(rows) ? rows : [])
    .map((row) => relationId((row as Record<string, unknown>)?.[tenancy.arrayTenantFieldName]))
    .filter((id): id is TenantId => id !== null);
  return { all: false, tenants };
};

export const inScope = (scope: Scope | null, tenant: unknown) => {
  if (!scope || scope.all) {
    return true;
  }
  const id = relationId(tenant);
  return id !== null && scope.tenants.some((own) => String(own) === String(id));
};

export const commentTenantWhere = (scope: Scope | null): Where | null =>
  !scope || scope.all ? null : { tenant: { in: [...scope.tenants] } };

export const userTenantWhere = (
  { tenancy }: CommentsServer,
  tenants: readonly TenantId[]
): Where | null => (tenancy ? { [tenancy.userTenantsPath]: { in: [...tenants] } } : null);

export const hasNoTenants = (scope: Scope | null) =>
  scope !== null && !scope.all && scope.tenants.length === 0;

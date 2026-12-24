import type { Payload } from "payload";

import { type Booted, createStaff, login, PASSWORD } from "./fixture";

const create = async (payload: Payload, collection: string, data: Record<string, unknown>) =>
  (await payload.create({
    collection: collection as never,
    data: data as never,
    overrideAccess: true,
  })) as {
    id: number;
  };

export const seedTenants = async (booted: Booted) => {
  const { payload } = booted;
  const tenantA = (await create(payload, "tenants", { name: "A" })).id;
  const tenantB = (await create(payload, "tenants", { name: "B" })).id;
  const staff = {
    admin: await createStaff(payload, "users", {
      email: "admin@test.local",
      name: "Admin",
      roles: ["admin"],
    }),
    editor: await createStaff(payload, "users", {
      email: "editor@test.local",
      name: "Editor A",
      roles: ["editor"],
      tenants: [tenantA],
    }),
    colleague: await createStaff(payload, "users", {
      email: "colleague@test.local",
      name: "<b>Colleague</b>",
      roles: ["editor"],
      tenants: [tenantA],
    }),
    viewer: await createStaff(payload, "users", {
      email: "viewer@test.local",
      name: "Viewer A",
      roles: ["viewer"],
      tenants: [tenantA],
    }),
    outsider: await createStaff(payload, "users", {
      email: "outsider@test.local",
      name: "Editor B",
      roles: ["editor"],
      tenants: [tenantB],
    }),
    homeless: await createStaff(payload, "users", {
      email: "homeless@test.local",
      name: "No Tenant",
      roles: ["editor"],
    }),
    noRole: await createStaff(payload, "users", {
      email: "norole@test.local",
      name: "No Role",
      roles: [],
      tenants: [tenantA],
    }),
    suspended: await createStaff(payload, "users", {
      email: "suspended@test.local",
      name: "Suspended",
      roles: ["admin", "suspended"],
      tenants: [tenantA],
    }),
  };
  await create(payload, "customers", { email: "customer@test.local", password: PASSWORD });
  const pages = {
    a: (await create(payload, "pages", { title: "Page A", tenant: tenantA })).id,
    b: (await create(payload, "pages", { title: "Page B", tenant: tenantB })).id,
    hidden: (await create(payload, "pages", { title: "Hidden A", tenant: tenantA, hidden: true }))
      .id,
  };
  const secret = (await create(payload, "secrets", { title: "Secret" })).id;
  const headers = {
    admin: await login(booted, "users", "admin@test.local"),
    editor: await login(booted, "users", "editor@test.local"),
    colleague: await login(booted, "users", "colleague@test.local"),
    viewer: await login(booted, "users", "viewer@test.local"),
    outsider: await login(booted, "users", "outsider@test.local"),
    homeless: await login(booted, "users", "homeless@test.local"),
    noRole: await login(booted, "users", "norole@test.local"),
    suspended: await login(booted, "users", "suspended@test.local"),
    customer: await login(booted, "customers", "customer@test.local"),
  };
  return { tenantA, tenantB, staff, pages, secret, headers };
};

export type Seed = Awaited<ReturnType<typeof seedTenants>>;

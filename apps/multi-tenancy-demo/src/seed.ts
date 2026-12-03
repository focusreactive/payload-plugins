import { getPayload, type Payload } from "payload";

import config from "./payload.config";
import type { User } from "./payload-types";

// Seeds the demo SQLite DB with two tenants (OpenAI + Anthropic), each owning
// its own slugged pages, plus three users that demonstrate tenant-scoped access:
//
//   - an admin (role `admin`) associated with BOTH tenants (the selector can switch)
//   - one editor per tenant (role `editor`), associated with only that tenant
//
// It creates the admin first and does every other write as that admin, through
// the access policy.
//
// Run from apps/multi-tenancy-demo:
//   bun run seed
//
// Idempotent: users and tenants are find-or-created (never duplicated), and
// pages are wiped and recreated on every run - safe to re-run.

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "admin@admin.com";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "admin";

type SeedPage = { title: string; slug: string; tagline: string; content: string };

type SeedTenant = {
  name: string;
  slug: string;
  // The single-tenant user that should only ever see this tenant.
  user: { email: string; password: string; name: string };
  pages: SeedPage[];
};

// Note: `home` and `products` exist for BOTH tenants - same slug, different
// content per tenant (a clean isolation demo). `research` is OpenAI-only and
// `safety` is Anthropic-only, so /openai/safety and /anthropic/research 404.
const TENANTS: SeedTenant[] = [
  {
    name: "OpenAI",
    slug: "openai",
    user: { email: "user@openai.com", password: "openai", name: "OpenAI User" },
    pages: [
      {
        title: "OpenAI",
        slug: "home",
        tagline: "Creating safe AGI that benefits all of humanity.",
        content:
          "OpenAI is an AI research and deployment company. We build frontier models like GPT and Codex, and ship them through products developers and businesses rely on every day.",
      },
      {
        title: "Products",
        slug: "products",
        tagline: "Frontier models, ready to build on.",
        content:
          "From ChatGPT to the API and Codex, our products put state-of-the-art models in your hands - with the tooling to deploy them responsibly at scale.",
      },
      {
        title: "Research",
        slug: "research",
        tagline: "Advancing the field, one breakthrough at a time.",
        content:
          "Our research spans reasoning, alignment, and multimodality. This page only exists under the OpenAI tenant - request /anthropic/research and you'll get a 404.",
      },
    ],
  },
  {
    name: "Anthropic",
    slug: "anthropic",
    user: { email: "user@anthropic.com", password: "anthropic", name: "Anthropic User" },
    pages: [
      {
        title: "Anthropic",
        slug: "home",
        tagline: "AI research and products that put safety at the frontier.",
        content:
          "Anthropic is an AI safety company. We build Claude - a family of models designed to be helpful, honest, and harmless - and the research that makes them trustworthy.",
      },
      {
        title: "Products",
        slug: "products",
        tagline: "Meet Claude, your AI collaborator.",
        content:
          "Claude powers everything from everyday chat to agentic coding with Claude Code. Same slug as OpenAI's Products page - entirely different tenant, entirely different content.",
      },
      {
        title: "Safety",
        slug: "safety",
        tagline: "Reliable, interpretable, steerable AI.",
        content:
          "Safety is the heart of what we do - interpretability, Constitutional AI, and responsible scaling. This page only exists under the Anthropic tenant; /openai/safety returns a 404.",
      },
    ],
  },
];

const seedAdmin = async (payload: Payload): Promise<User> => {
  // security-allow local-api: the seed looks up its own admin by email before any user exists to act as
  const existing = await payload.find({
    collection: "users",
    where: { email: { equals: ADMIN_EMAIL } },
    limit: 1,
  });
  let admin = existing.docs[0];
  if (!admin) {
    // security-allow local-api: creates the first admin, which no signed-in user exists yet to do
    admin = await payload.create({
      collection: "users",
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, name: "Demo Admin", roles: ["admin"] },
    });
    payload.logger.info(`Created admin ${ADMIN_EMAIL}`);
  }
  if (!admin.roles?.includes("admin")) {
    throw new Error(
      `${ADMIN_EMAIL} exists without the admin role. Delete the demo database file and run the seed again.`
    );
  }
  return { ...admin, collection: "users" };
};

const findOrCreateEditor = async (payload: Payload, user: User, editor: SeedTenant["user"]) => {
  const existing = await payload.find({
    collection: "users",
    where: { email: { equals: editor.email } },
    limit: 1,
    overrideAccess: false,
    user,
  });
  const found = existing.docs[0];
  if (found) {
    payload.logger.info(`User ${editor.email} already exists - left untouched`);
    return found.id;
  }
  const created = await payload.create({
    collection: "users",
    data: { ...editor, roles: ["editor"] },
    overrideAccess: false,
    user,
  });
  payload.logger.info(`Created editor ${editor.email}`);
  return created.id;
};

const findOrCreateTenant = async (payload: Payload, user: User, tenant: SeedTenant) => {
  const existing = await payload.find({
    collection: "tenants",
    where: { slug: { equals: tenant.slug } },
    limit: 1,
    overrideAccess: false,
    user,
  });
  const found = existing.docs[0];
  if (found) {
    return found.id;
  }
  const created = await payload.create({
    collection: "tenants",
    data: { name: tenant.name, slug: tenant.slug },
    overrideAccess: false,
    user,
  });
  return created.id;
};

const seedTenant = async (payload: Payload, user: User, tenant: SeedTenant) => {
  const tenantId = await findOrCreateTenant(payload, user, tenant);
  await payload.delete({
    collection: "pages",
    where: { tenant: { equals: tenantId } },
    overrideAccess: false,
    user,
  });
  // Pages have drafts enabled (for visual editing), so publish them explicitly
  // - otherwise the public, non-draft frontend would render nothing.
  await Promise.all(
    tenant.pages.map((page) =>
      payload.create({
        collection: "pages",
        data: { ...page, tenant: tenantId, _status: "published" },
        overrideAccess: false,
        user,
      })
    )
  );

  // This editor belongs to exactly ONE tenant. Logged in as them, the admin
  // tenant selector has nothing to switch to, and the policy refuses every
  // page of the other tenant.
  const editorId = await findOrCreateEditor(payload, user, tenant.user);
  await payload.update({
    collection: "users",
    id: editorId,
    data: { tenants: [{ tenant: tenantId }] },
    overrideAccess: false,
    user,
  });
  return tenantId;
};

const run = async () => {
  const payload = await getPayload({ config });
  const admin = await seedAdmin(payload);

  const tenantIds: number[] = [];
  for (const tenant of TENANTS) {
    tenantIds.push(await seedTenant(payload, admin, tenant));
  }

  await payload.update({
    collection: "users",
    id: admin.id,
    data: { tenants: tenantIds.map((tenant) => ({ tenant })) },
    overrideAccess: false,
    user: admin,
  });

  payload.logger.info(`Seeded ${TENANTS.length} tenants with pages and scoped users.`);
};

await run();
process.exit(0);

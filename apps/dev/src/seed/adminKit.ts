import type { Payload } from "payload";

import type { User } from "../payload-types";

// Documents that give the admin kit's dashboard, queues and presets something to show. Seeded only
// with SEED_ADMIN_KIT=1: the translator scenarios count the documents a list holds.

const DAY = 24 * 60 * 60 * 1000;
const PAGES = 24;
const ARTICLES = 8;
const PRESETS = [
  { title: "Pages in review", status: "draft" },
  { title: "Published pages", status: "published" },
];

const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

type Dates = { createdAt: string; updatedAt: string };

const backdate = async (
  payload: Payload,
  collection: "pages" | "articles",
  id: number,
  at: Dates
) => {
  // security-allow payload-db: the Local API stamps its own dates; the sandbox seed ages a document it has just created
  await payload.db.updateOne({ collection, id, data: at });
  if (collection !== "pages") return;

  // security-allow payload-db: a draft is read from its latest version, so that version of the seed's own page needs the same dates
  const { docs } = await payload.db.findVersions({
    collection,
    where: { parent: { equals: id } },
    sort: "-updatedAt",
    limit: 1,
  });
  const latest = docs[0];
  if (!latest) return;
  // security-allow payload-db: writes the dates of the version found above, of a page the sandbox seed created
  await payload.db.updateVersion({
    collection,
    id: latest.id,
    versionData: { ...latest, ...at, version: { ...latest.version, ...at } },
  });
};

const userBy = async (payload: Payload, email: string): Promise<User> => {
  // security-allow local-api: the sandbox seed looks up its own user by email, to act as that user
  const { docs } = await payload.find({
    collection: "users",
    where: { email: { equals: email } },
    limit: 1,
  });
  const user = docs[0];
  if (!user) throw new Error(`SEED_ADMIN_KIT=1 needs ${email}: run it with SEED_SCENARIOS=1`);
  return user;
};

const seedPages = async (payload: Payload, context: Record<string, unknown>) => {
  const pages = [];
  for (let index = 0; index < PAGES; index += 1) {
    // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
    const page = await payload.create({
      collection: "pages",
      locale: "en",
      data: {
        title: `QA admin-kit: page ${index + 1}`,
        slug: `qa-admin-kit-${index + 1}`,
        ...(index % 4 === 0 ? {} : { seoTitle: `Page ${index + 1}` }),
        _status: index % 3 === 0 ? "draft" : "published",
      },
      context,
    });
    const age = Math.round((index * 89) / (PAGES - 1));
    await backdate(payload, "pages", page.id, {
      createdAt: daysAgo(age + 2),
      updatedAt: daysAgo(age),
    });
    pages.push(page);
  }
  return pages;
};

const seedArticle = async (
  payload: Payload,
  title: string,
  at: Dates,
  context: Record<string, unknown>
) => {
  // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
  const article = await payload.create({
    collection: "articles",
    locale: "en",
    data: { title },
    context,
  });
  await backdate(payload, "articles", article.id, at);
  return article;
};

const seedPresets = async (payload: Payload, admin: User) => {
  for (const { title, status } of PRESETS) {
    // security-allow local-api: the sandbox seed checks whether an earlier run already saved its own shared preset
    const existing = await payload.count({
      collection: "payload-query-presets",
      where: { title: { equals: title } },
    });
    if (existing.totalDocs > 0) continue;
    await payload.create({
      collection: "payload-query-presets",
      data: {
        title,
        relatedCollection: "pages",
        where: { _status: { equals: status } },
        access: {
          read: { constraint: "everyone" },
          update: { constraint: "onlyMe" },
          delete: { constraint: "onlyMe" },
        },
      },
      user: admin,
      overrideAccess: false,
    });
  }
};

const SEEDED_JOB = "seed-admin-kit:scheduled-publish";

type SeededJob = { id: number; waitUntil: string };

export const schedulePublish = async (payload: Payload, pageId: number, admin: User) => {
  const earlier = await payload.kv.get<SeededJob>(SEEDED_JOB);
  if (earlier) {
    // SQLite can give a finished job's id to a new one, so the time has to match too.
    // security-allow local-api: clears the one publish job an earlier run of the sandbox seed queued, whose page is gone
    await payload.delete({
      collection: "payload-jobs",
      where: {
        and: [{ id: { equals: earlier.id } }, { waitUntil: { equals: earlier.waitUntil } }],
      },
    });
  }

  const waitUntil = new Date(Date.now() + DAY);
  // security-allow local-api: queues Payload's own publish task for a page the sandbox seed created, as its admin user
  const { id } = await payload.jobs.queue({
    task: "schedulePublish",
    waitUntil,
    input: {
      type: "publish",
      doc: { relationTo: "pages", value: pageId },
      user: { relationTo: "users", value: admin.id },
    },
  });
  await payload.kv.set(SEEDED_JOB, { id, waitUntil: waitUntil.toISOString() });
};

export const seedAdminKit = async (
  payload: Payload,
  emails: { admin: string; editor: string; author: string },
  context: Record<string, unknown>
) => {
  const admin = await userBy(payload, emails.admin);
  const editor = await userBy(payload, emails.editor);
  const author = await userBy(payload, emails.author);

  const pages = await seedPages(payload, context);
  const untouched = { createdAt: daysAgo(120), updatedAt: daysAgo(90) };
  await seedArticle(payload, "QA admin-kit: untouched article", untouched, context);
  const articles = [];
  for (let index = 0; index < ARTICLES; index += 1) {
    const at = daysAgo(index * 11 + 1);
    const dates = { createdAt: at, updatedAt: at };
    articles.push(await seedArticle(payload, `QA admin-kit: article ${index + 1}`, dates, context));
  }

  await payload.update({
    collection: "pages",
    id: pages[1].id,
    data: { title: "QA admin-kit: page 2 (edited by the editor)" },
    user: { ...editor, collection: "users" },
    overrideAccess: false,
    context,
  });
  await payload.update({
    collection: "articles",
    id: articles[0].id,
    data: { title: "QA admin-kit: article 1 (edited by the author)" },
    user: { ...author, collection: "users" },
    overrideAccess: false,
    context,
  });

  const acting = { ...admin, collection: "users" as const };
  await seedPresets(payload, acting);
  await schedulePublish(payload, pages[0].id, acting);
  payload.logger.info(
    `Seeded the admin kit's ${PAGES} pages, ${ARTICLES + 1} articles and presets`
  );
};

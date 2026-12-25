import { getPayload, type Payload } from "payload";

import config from "./payload.config";
import { seedAdminKit } from "./seed/adminKit";
import { articles } from "./seed/articles";
import { footerDe, footerEn, headerDe, headerEn } from "./seed/globals";
import { IMAGES, LOGO, renderImage } from "./seed/media";
import { type ImageIds, pageTranslations, pagesEn } from "./seed/pages";
import { deepNestSample } from "./seed/playground";
import {
  handWrittenTitle,
  scenarioArticles,
  scenarioPageData,
  scenarioPages,
  scenarioPlaygrounds,
} from "./seed/scenarios";

// Seeds the dev SQLite DB with a fictional company's site: pages with heroes and content sections,
// a blog whose rich text holds blocks (callouts with their own rich text, testimonials, calls to
// action, inline glossary terms), deep-nested playground documents, and hand-written French and
// German on some documents, so the panel shows locales written by hand. Run from apps/dev:
//   bun run seed
//
// Idempotent: media, pages, articles and playground are wiped and recreated on every run; the users
// are find-or-created; the header and footer globals are overwritten in en and de, and fr is
// left empty.

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "dev@example.com";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "dev123456";

type SeedUser = { email: string; title: string; roles: ("admin" | "editor" | "author")[] };

const DEV_USER: SeedUser = { email: ADMIN_EMAIL, title: "Dev Admin", roles: [] };

// With DEV_USER, one user per role and right in access.policy.ts. Seeded only with
// SEED_SCENARIOS=1: the password is known, and a deployed apps/dev must not get an admin by it.
const SCENARIO_USERS: SeedUser[] = [
  { email: "author@example.com", title: "Author", roles: ["author"] },
  { email: "editor@example.com", title: "Editor", roles: ["editor"] },
  { email: "admin@example.com", title: "Admin", roles: ["admin"] },
];

// Articles and playground auto-translate on save, and the provider may be a paid one: the seed
// writes the way the plugin writes its own translations, which auto-translate leaves alone.
const QUIETLY = { translatorSkipAutoTranslate: true };

const seedGlobals = async (payload: Payload) => {
  const logoData = await renderImage(LOGO);
  // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
  const logo = await payload.create({
    collection: "media",
    data: { alt: LOGO.alt, title: LOGO.title },
    file: { data: logoData, mimetype: "image/png", name: `${LOGO.key}.png`, size: logoData.length },
  });
  // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
  await payload.updateGlobal({ slug: "header", locale: "en", data: headerEn(logo.id) });
  // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
  await payload.updateGlobal({ slug: "header", locale: "de", data: headerDe });
  // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
  const footer = await payload.updateGlobal({ slug: "footer", locale: "en", data: footerEn });
  // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
  await payload.updateGlobal({
    slug: "footer",
    locale: "de",
    data: footerDe(footer.sections ?? []),
  });
  payload.logger.info("Seeded the header and footer globals: en complete, de partial, fr empty");
};

const seedUsers = async (payload: Payload, users: SeedUser[]) => {
  for (const user of users) {
    // security-allow local-api: the seed looks up its own users by email before any user exists to act as
    const existing = await payload.find({
      collection: "users",
      where: { email: { equals: user.email } },
      limit: 1,
    });
    if (existing.docs.length === 0) {
      // security-allow local-api: creates the sandbox users, which no signed-in user exists yet to do
      await payload.create({ collection: "users", data: { ...user, password: ADMIN_PASSWORD } });
      payload.logger.info(`Created user ${user.email} / ${ADMIN_PASSWORD}`);
    }
  }
};

const seedScenarios = async (payload: Payload) => {
  await seedUsers(payload, SCENARIO_USERS);
  for (const scenarioPage of scenarioPages) {
    // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
    const created = await payload.create({
      collection: "pages",
      locale: "en",
      data: scenarioPageData(scenarioPage),
      context: QUIETLY,
    });
    if (scenarioPage.handWritten) {
      // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
      await payload.update({
        collection: "pages",
        id: created.id,
        locale: scenarioPage.handWritten,
        data: { title: handWrittenTitle(scenarioPage.id), _status: scenarioPage.status },
        context: QUIETLY,
      });
    }
  }
  for (const article of scenarioArticles) {
    // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
    await payload.create({ collection: "articles", locale: "en", data: article, context: QUIETLY });
  }
  for (const playground of scenarioPlaygrounds) {
    // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
    await payload.create({
      collection: "playground",
      locale: "en",
      data: { ...playground, _status: "published" },
      context: QUIETLY,
    });
  }
  payload.logger.info(
    `Seeded scenario documents: ${scenarioPages.length} pages, ${scenarioArticles.length} articles, ${scenarioPlaygrounds.length} playground`
  );
};

const run = async () => {
  const payload = await getPayload({ config });
  const wipe = (collection: "media" | "pages" | "articles" | "playground") => {
    // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it empties a fixture collection of the dev database before refilling it
    return payload.delete({ collection, where: { id: { exists: true } }, context: QUIETLY });
  };

  await seedUsers(payload, [DEV_USER]);

  await wipe("pages");
  await wipe("articles");
  await wipe("playground");
  await wipe("media");

  const img: ImageIds = {};
  for (const image of IMAGES) {
    const data = await renderImage(image);
    // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
    const created = await payload.create({
      collection: "media",
      data: { alt: image.alt, title: image.title },
      file: { data, mimetype: "image/png", name: `${image.key}.png`, size: data.length },
    });
    img[image.key] = created.id;
  }
  payload.logger.info(`Seeded ${IMAGES.length} images`);

  await seedGlobals(payload);

  const translations = pageTranslations(img);
  for (const { status, ...page } of pagesEn(img)) {
    // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
    const created = await payload.create({
      collection: "pages",
      locale: "en",
      data: { ...page, _status: status },
      context: QUIETLY,
    });
    for (const [locale, translation] of Object.entries(translations[page.slug] ?? {})) {
      // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
      await payload.update({
        collection: "pages",
        id: created.id,
        locale: locale as "de" | "fr",
        data: { ...translation, _status: status },
        context: QUIETLY,
      });
    }
  }
  payload.logger.info(`Seeded ${pagesEn(img).length} pages`);

  for (const { title, content, translations: byLocale } of articles) {
    // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
    const created = await payload.create({
      collection: "articles",
      locale: "en",
      data: { title, content },
      context: QUIETLY,
    });
    for (const [locale, translated] of Object.entries(byLocale ?? {})) {
      // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
      await payload.update({
        collection: "articles",
        id: created.id,
        locale: locale as "de" | "fr",
        data: { content: translated },
        context: QUIETLY,
      });
    }
  }
  payload.logger.info(`Seeded ${articles.length} articles`);

  // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
  await payload.create({
    collection: "playground",
    locale: "en",
    data: { ...deepNestSample, _status: "published" },
    context: QUIETLY,
  });
  // security-allow local-api: the sandbox seed, run from a shell with no signed-in user; it writes only the dev database's own fixture content
  await payload.create({
    collection: "playground",
    locale: "en",
    data: { ...deepNestSample, title: "Deep nest — draft copy (en)", _status: "draft" },
    context: QUIETLY,
  });
  payload.logger.info("Seeded 2 playground documents");

  if (process.env.SEED_SCENARIOS === "1") await seedScenarios(payload);
  if (process.env.SEED_ADMIN_KIT === "1") {
    const emails = {
      admin: "admin@example.com",
      editor: "editor@example.com",
      author: "author@example.com",
    };
    await seedAdminKit(payload, emails, QUIETLY);
  }

  payload.logger.info(`Seed complete. Sign in as ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
};

try {
  await run();
  process.exit(0);
} catch (error) {
  // biome-ignore lint/suspicious/noConsole: standalone script — payload logger may be unavailable on failure
  console.error(error);
  process.exit(1);
}

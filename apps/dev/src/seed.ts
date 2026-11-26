import { getPayload } from "payload";

import config from "./payload.config";
import { articles } from "./seed/articles";
import { IMAGES, renderImage } from "./seed/media";
import type { ImageIds } from "./seed/pages";
import { pageTranslations, pagesEn } from "./seed/pages";
import { deepNestSample } from "./seed/playground";

// Seeds the dev SQLite DB with a fictional company's site: pages with heroes and content sections,
// a blog whose rich text holds blocks (callouts with their own rich text, testimonials, calls to
// action, inline glossary terms), deep-nested playground documents, and hand-written French and
// German on some documents, so the panel shows locales written by hand. Run from apps/dev:
//   bun run seed
//
// Idempotent: media, pages, articles and playground are wiped and recreated on every run; the admin
// user is find-or-created; the Header global is upserted.

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "dev@example.com";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "dev123456";

// Articles and playground auto-translate on save, and the provider may be a paid one: the seed
// writes the way the plugin writes its own translations, which auto-translate leaves alone.
const QUIETLY = { translatorSkipAutoTranslate: true };

const run = async () => {
  const payload = await getPayload({ config });
  const wipe = (collection: "media" | "pages" | "articles" | "playground") =>
    payload.delete({ collection, where: { id: { exists: true } }, context: QUIETLY });

  const existingUser = await payload.find({
    collection: "users",
    where: { email: { equals: ADMIN_EMAIL } },
    limit: 1,
  });
  if (existingUser.docs.length === 0) {
    await payload.create({
      collection: "users",
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, title: "Dev Admin" },
    });
    payload.logger.info(`Created admin user ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  }

  await payload.updateGlobal({ slug: "header", data: { name: "Northwind Localization" } });

  await wipe("pages");
  await wipe("articles");
  await wipe("playground");
  await wipe("media");

  const img: ImageIds = {};
  for (const image of IMAGES) {
    const data = await renderImage(image);
    const created = await payload.create({
      collection: "media",
      data: { alt: image.alt, title: image.title },
      file: { data, mimetype: "image/png", name: `${image.key}.png`, size: data.length },
    });
    img[image.key] = created.id;
  }
  payload.logger.info(`Seeded ${IMAGES.length} images`);

  const translations = pageTranslations(img);
  for (const { status, ...page } of pagesEn(img)) {
    const created = await payload.create({
      collection: "pages",
      locale: "en",
      data: { ...page, _status: status },
      context: QUIETLY,
    });
    for (const [locale, translation] of Object.entries(translations[page.slug] ?? {})) {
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
    const created = await payload.create({
      collection: "articles",
      locale: "en",
      data: { title, content },
      context: QUIETLY,
    });
    for (const [locale, translated] of Object.entries(byLocale ?? {})) {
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

  await payload.create({
    collection: "playground",
    locale: "en",
    data: { ...deepNestSample, _status: "published" },
    context: QUIETLY,
  });
  await payload.create({
    collection: "playground",
    locale: "en",
    data: { ...deepNestSample, title: "Deep nest — draft copy (en)", _status: "draft" },
    context: QUIETLY,
  });
  payload.logger.info("Seeded 2 playground documents");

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

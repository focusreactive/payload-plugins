import { getPayload } from "payload";

import type { User } from "./payload-types";

import config from "./payload.config";

// Seeds the dev SQLite DB with content in the `en` source locale only, so the translator
// plugin has saved sources to translate FROM (de/fr/es stay empty on purpose). Run from apps/dev:
//   bun run seed
//
// Idempotent: the content collections (pages, articles, playground) are wiped and recreated on
// every run, the admin user is find-or-created (never duplicated), and the Header global is
// upserted. So you always end up with the same known dataset — safe to re-run after `rm dev.db`.

const ADMIN_EMAIL = process.env.SEED_ADMIN_EMAIL ?? "dev@example.com";
const ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? "dev123456";

// One user per admin-kit role; the admin above has no role, which counts as admin.
const ROLE_USERS = [
  {
    role: "editor" as const,
    email: process.env.SEED_EDITOR_EMAIL ?? "editor@example.com",
    password: process.env.SEED_EDITOR_PASSWORD ?? "dev123456",
    title: "Dev Editor",
  },
  {
    role: "author" as const,
    email: process.env.SEED_AUTHOR_EMAIL ?? "author@example.com",
    password: process.env.SEED_AUTHOR_PASSWORD ?? "dev123456",
    title: "Dev Author",
  },
];

const REVIEW_PRESET = "Pages in review";
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(Date.now() - days * DAY).toISOString();

// --- Lexical node builders (Payload default editor) ------------------------------------------
// Child nodes are typed loosely by Payload (root.children is `{ [k]: unknown; type; version }[]`),
// so only the root needs the narrow `as const` on direction/format — the rest is free-form.
type LexNode = { type: string; version: number; [k: string]: unknown };
type Inline = string | LexNode;

// Inline text. `format` is a bitmask: bold=1, italic=2, underline=8, code=16.
const BOLD = 1;
const ITALIC = 2;
const UNDERLINE = 8;
const CODE = 16;
const txt = (text: string, format = 0): LexNode => ({
  type: "text",
  detail: 0,
  format,
  mode: "normal",
  style: "",
  text,
  version: 1,
});
const link = (text: string, url: string): LexNode => ({
  type: "link",
  fields: { linkType: "custom", newTab: true, url },
  children: [txt(text)],
  direction: "ltr",
  format: "",
  indent: 0,
  version: 3,
});
// Inline children may be plain strings (→ text nodes) or pre-built nodes (txt/link).
const asNode = (x: Inline): LexNode => (typeof x === "string" ? txt(x) : x);

// Block-level nodes.
const para = (...children: Inline[]): LexNode => ({
  type: "paragraph",
  children: children.map(asNode),
  direction: "ltr",
  format: "",
  indent: 0,
  textFormat: 0,
  version: 1,
});
const heading = (tag: "h2" | "h3", ...children: Inline[]): LexNode => ({
  type: "heading",
  tag,
  children: children.map(asNode),
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
});
const quote = (...children: Inline[]): LexNode => ({
  type: "quote",
  children: children.map(asNode),
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
});
const li = (...children: Inline[]): LexNode => ({
  type: "listitem",
  value: 1,
  children: children.map(asNode),
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
});

// A list. Items may be plain strings, pre-built `li(...)` rows (for inline formatting), or a
// nested `list(...)` (wrapped in a listitem to indent it) — so lists can nest arbitrarily.
const list = (listType: "bullet" | "number", ...items: (string | LexNode)[]): LexNode => ({
  type: "list",
  listType,
  tag: listType === "bullet" ? "ul" : "ol",
  start: 1,
  children: items.map((item, i) => {
    const node = typeof item === "string" ? li(item) : item.type === "listitem" ? item : li(item);
    return { ...node, value: i + 1 };
  }),
  direction: "ltr",
  format: "",
  indent: 0,
  version: 1,
});

// Root wrapper. Pass block-level nodes. The `as const` on the root is required — Payload types
// root.direction/format as unions, and a bare string literal widens to `string` otherwise.
const doc = (...children: LexNode[]) => ({
  root: {
    type: "root",
    children,
    direction: "ltr" as const,
    format: "" as const,
    indent: 0,
    version: 1,
  },
});

// hero + content blocks both pass through withSectionVisibility, which only adds an optional
// hidden checkbox — no extra required data needed here.
const heroBlock = (title: string, description: string, ctaLabel: string) => ({
  blockType: "hero" as const,
  title,
  description,
  cta: [{ label: ctaLabel, url: "#" }],
});

const contentBlock = (content: ReturnType<typeof doc>) => ({
  blockType: "content" as const,
  content,
});

const run = async () => {
  const payload = await getPayload({ config });
  const wipe = (collection: "pages" | "articles" | "playground") =>
    payload.delete({ collection, where: { id: { exists: true } } });

  // --- Admin user (find-or-create; never duplicated) -----------------------------------------
  const existingUser = await payload.find({
    collection: "users",
    where: { email: { equals: ADMIN_EMAIL } },
    limit: 1,
  });
  if (existingUser.docs.length === 0) {
    await payload.create({
      collection: "users",
      data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD, title: "Dev Admin", role: null },
    });
    payload.logger.info(`Created admin user ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  } else {
    payload.logger.info(`Admin user ${ADMIN_EMAIL} already exists — left untouched`);
  }

  const users: Record<string, User> = {};
  for (const { role, email, password, title } of ROLE_USERS) {
    const found = await payload.find({
      collection: "users",
      where: { email: { equals: email } },
      limit: 1,
    });
    users[role] =
      found.docs[0] ??
      (await payload.create({ collection: "users", data: { email, password, title, role } }));
    payload.logger.info(`${role} user ${email} ready`);
  }
  const admin = (
    await payload.find({ collection: "users", where: { email: { equals: ADMIN_EMAIL } }, limit: 1 })
  ).docs[0];
  if (!admin) {
    throw new Error(`Seed: the admin user ${ADMIN_EMAIL} is missing`);
  }

  // --- Header global (upsert) ----------------------------------------------------------------
  await payload.updateGlobal({ slug: "header", data: { name: "Dev Site" } });

  // --- Pages (wipe + recreate) ---------------------------------------------------------------
  await wipe("pages");
  const pages = [
    {
      title: "Home",
      slug: "home",
      seoTitle: "Home — Dev Site",
      metaDescription: "The landing page of the dev sandbox.",
      sections: [
        heroBlock(
          "Welcome to the Dev Site",
          "A sandbox for exercising the Payload plugins.",
          "Get started"
        ),
        contentBlock(
          doc(
            heading("h2", "Welcome aboard"),
            para(
              txt("This content section is a "),
              txt("localized", BOLD),
              txt(" rich-text block. Switch locale and translate it with the "),
              txt("field control", ITALIC),
              txt(".")
            ),
            heading("h3", "What you can do here"),
            list(
              "bullet",
              "Edit blocks inline in the admin",
              "Translate any field from the en source",
              "Preview the page live"
            ),
            para(
              txt("Read more in the "),
              link("Payload docs", "https://payloadcms.com/docs"),
              txt(".")
            ),
            quote(
              "Rich text seeds make the editor feel real — headings, lists, links and emphasis."
            )
          )
        ),
      ],
    },
    {
      title: "About",
      slug: "about",
      seoTitle: "About — Dev Site",
      metaDescription: "About the dev sandbox.",
      sections: [
        heroBlock("About us", "Who we are and what this sandbox is for.", "Learn more"),
        contentBlock(
          doc(
            heading("h2", "About this sandbox"),
            para(
              txt(
                "The about page demonstrates a second document with the same block structure but "
              ),
              txt("different", ITALIC),
              txt(" rich content.")
            ),
            heading("h3", "Numbered steps"),
            list(
              "number",
              "Create a document",
              "Fill the fields in en",
              "Switch locale and translate"
            ),
            quote("Every block is shared across locales; only the leaf values differ per locale.")
          )
        ),
      ],
    },
  ];
  for (const data of pages) {
    const created = await payload.create({ collection: "pages", locale: "en", data });
    payload.logger.info(`Seeded page "${data.title}" id=${created.id}`);
  }

  // createdAt/updatedAt are stamped by the Local API; the adapter keeps explicit values.
  const backdate = async (
    collection: "pages" | "articles",
    id: number | string,
    at: { createdAt: string; updatedAt: string }
  ) => {
    await payload.db.updateOne({ collection, id, data: at });
    if (collection !== "pages") {
      return;
    }
    // Draft reads come from the versions table, so the latest version needs the same dates.
    const { docs } = await payload.db.findVersions({
      collection,
      where: { parent: { equals: id } },
      sort: "-updatedAt",
      limit: 1,
    });
    const latest = docs[0];
    if (latest) {
      await payload.db.updateVersion({
        collection,
        id: latest.id,
        versionData: { ...latest, ...at, version: { ...latest.version, ...at } },
      });
    }
  };

  const SPREAD = 24;
  const spread = [];
  for (let index = 0; index < SPREAD; index += 1) {
    const created = await payload.create({
      collection: "pages",
      locale: "en",
      data: {
        title: `QA admin-kit: page ${index + 1}`,
        slug: `qa-admin-kit-${index + 1}`,
        ...(index % 4 === 0 ? {} : { seoTitle: `Page ${index + 1}` }),
        _status: index % 3 === 0 ? "draft" : "published",
      },
    });
    const age = Math.round((index * 89) / (SPREAD - 1));
    await backdate("pages", created.id, {
      createdAt: daysAgo(age + 2),
      updatedAt: daysAgo(age),
    });
    spread.push(created);
  }
  payload.logger.info(`Seeded ${spread.length} pages across 90 days`);

  const sharedPresets = [
    { title: REVIEW_PRESET, where: { _status: { equals: "draft" } } },
    { title: "Published pages", where: { _status: { equals: "published" } } },
  ];
  for (const { title, where } of sharedPresets) {
    const presets = await payload.find({
      collection: "payload-query-presets",
      where: { title: { equals: title } },
      limit: 1,
      overrideAccess: true,
    });
    if (presets.docs.length === 0) {
      await payload.create({
        collection: "payload-query-presets",
        user: admin,
        overrideAccess: false,
        data: {
          title,
          relatedCollection: "pages",
          where,
          access: {
            read: { constraint: "everyone" },
            update: { constraint: "onlyMe" },
            delete: { constraint: "onlyMe" },
          },
        },
      });
      payload.logger.info(`Created the shared preset "${title}"`);
    }
  }

  await payload.delete({
    collection: "payload-jobs",
    where: { taskSlug: { equals: "schedulePublish" } },
  });
  const scheduled = spread.find((page) => page._status === "draft") ?? spread[0];
  await payload.jobs.queue({
    task: "schedulePublish",
    waitUntil: new Date(Date.now() + DAY),
    input: {
      type: "publish",
      doc: { relationTo: "pages", value: scheduled.id },
      user: { relationTo: "users", value: admin.id },
    },
  });
  payload.logger.info(`Scheduled page ${scheduled.id} to publish tomorrow`);

  // --- Articles (wipe + recreate) ------------------------------------------------------------
  await wipe("articles");
  const articles = [
    {
      title: "First article",
      content: doc(
        heading("h2", "Introduction"),
        para(
          txt("This is the top-level rich-text body of the first article. It mixes "),
          txt("bold", BOLD),
          txt(" and "),
          txt("italic", ITALIC),
          txt(" text, plus a "),
          link("link", "https://payloadcms.com"),
          txt(".")
        ),
        heading("h3", "Key points"),
        list("bullet", "Headings at two levels", "An unordered list", "Inline emphasis and links"),
        heading("h2", "Why it matters"),
        para(
          txt(
            "Use the per-field translate control to translate all of this from en into de, fr or es."
          )
        ),
        quote("A good seed exercises every node the editor can produce.")
      ),
    },
    {
      // Every sentence here is one German forces out of English order: the participle or the
      // infinitive lands at the end of the clause, and negation moves behind the object. The
      // formatting and the links sit on exactly those travelling words, so a translation that
      // keeps each piece in its source slot produces visibly broken German — which is what
      // separates translating a container as one string from translating node by node.
      title: "Word order",
      content: doc(
        heading("h2", "Why word order ", txt("matters", BOLD)),
        para(
          txt("The team has "),
          txt("published", BOLD),
          txt(" the "),
          txt("new documentation", ITALIC),
          txt(".")
        ),
        para(
          txt("We can "),
          txt("send", BOLD),
          txt(" you the "),
          link("full report", "https://payloadcms.com"),
          txt(" tomorrow.")
        ),
        para(
          txt("She did "),
          txt("not", BOLD),
          txt(" read the "),
          txt("manual", ITALIC),
          txt(" before she started.")
        ),
        para(
          txt("If you "),
          txt("register", BOLD),
          txt(" today, you will receive the "),
          txt("early access", ITALIC),
          txt(".")
        ),
        para(
          txt("An editor must be able to "),
          txt("reorder", BOLD),
          txt(" the "),
          link("inline links", "https://payloadcms.com/docs"),
          txt(" freely.")
        ),
        list(
          "bullet",
          li(
            txt("You have "),
            txt("already", BOLD),
            txt(" translated this "),
            txt("page", ITALIC),
            txt(".")
          ),
          li(
            txt("We will "),
            txt("not", BOLD),
            txt(" publish it "),
            txt("today", ITALIC),
            txt(".")
          ),
          li(
            txt("The reviewer has "),
            txt("approved", BOLD),
            txt(" every "),
            link("open change", "https://payloadcms.com"),
            txt(".")
          )
        ),
        quote(
          txt("Nobody can "),
          txt("guarantee", BOLD),
          txt(" that the "),
          txt("source order", ITALIC),
          txt(" survives a translation.")
        )
      ),
    },
    {
      title: "Second article",
      content: doc(
        heading("h2", "A shorter piece"),
        para(txt("Another article so the list view has more than one row.")),
        list("number", "First step", "Second step", "Third step")
      ),
    },
  ];
  const seededArticles = [];
  for (const data of articles) {
    const created = await payload.create({ collection: "articles", locale: "en", data });
    seededArticles.push(created);
    payload.logger.info(`Seeded article "${data.title}" id=${created.id}`);
  }

  const stale = await payload.create({
    collection: "articles",
    locale: "en",
    data: { title: "QA admin-kit: untouched article" },
  });
  await backdate("articles", stale.id, { createdAt: daysAgo(120), updatedAt: daysAgo(90) });
  for (let index = 0; index < 8; index += 1) {
    const article = await payload.create({
      collection: "articles",
      locale: "en",
      data: { title: `QA admin-kit: article ${index + 1}` },
    });
    const age = index * 11 + 1;
    await backdate("articles", article.id, { createdAt: daysAgo(age), updatedAt: daysAgo(age) });
  }
  await payload.update({
    collection: "pages",
    id: spread[1].id,
    data: { title: "QA admin-kit: page 2 (edited by the editor)" },
    user: users.editor,
    overrideAccess: false,
  });
  await payload.update({
    collection: "articles",
    id: seededArticles[0].id,
    data: { title: "First article (edited by the author)" },
    user: users.author,
    overrideAccess: false,
  });
  payload.logger.info("Seeded edits by the editor and the author");

  // --- Playground (wipe + recreate) — deep-nest sample at EVERY nesting depth -----------------
  await wipe("playground");
  const playground = await payload.create({
    collection: "playground",
    locale: "en",
    data: {
      title: "Deep nest sample (en)",
      layout: [
        {
          blockType: "deepNest",
          // group → collapsible → row (heading/subheading) + richText (intro)
          panel: {
            heading: "Panel heading (en)",
            subheading: "Panel subheading, a textarea inside group → collapsible → row (en).",
            intro: doc(
              heading("h3", "Panel intro (en)"),
              para(
                txt("Group → collapsible rich text with "),
                txt("bold", BOLD),
                txt(", "),
                txt("italic", ITALIC),
                txt(" and a "),
                link("link", "https://payloadcms.com"),
                txt(" (en).")
              ),
              list(
                "bullet",
                "First intro point (en)",
                list("bullet", "Nested bullet A (en)", "Nested bullet B (en)"),
                "Second intro point (en)"
              ),
              list("number", "Ordered one (en)", "Ordered two (en)")
            ),
          },
          // named tab
          meta: {
            seoTitle: "SEO title from the named Meta tab (en)",
            seoDescription: "SEO description textarea from the named Meta tab (en).",
          },
          // unnamed (transparent) tab
          body: doc(
            heading("h2", "Body heading (en)"),
            para(
              txt("Unnamed-tab rich text, transparent in the path. Inline "),
              txt("code", CODE),
              txt(" and "),
              txt("underline", UNDERLINE),
              txt(" (en).")
            ),
            heading("h3", "A subsection (en)"),
            quote(txt("A blockquote with "), txt("emphasis", ITALIC), txt(" inside (en).")),
            list(
              "number",
              "Step one (en)",
              li(txt("Step two with a "), link("link", "https://payloadcms.com"), txt(" (en)"))
            )
          ),
          // array, with a collapsible inside each row wrapping the richText
          items: [
            {
              label: "Item one label (en)",
              richBody: doc(
                heading("h3", "Item one body (en)"),
                para(txt("Array → collapsible rich text (en).")),
                list(
                  "bullet",
                  "Point A (en)",
                  list("bullet", "Sub-point A1 (en)", "Sub-point A2 (en)"),
                  "Point B (en)"
                )
              ),
            },
            {
              label: "Item two label (en)",
              richBody: doc(
                para(
                  txt("Item two body with "),
                  txt("bold", BOLD),
                  txt(" and "),
                  txt("italic", ITALIC),
                  txt(" (en).")
                ),
                quote("A short quote in item two (en).")
              ),
            },
          ],
          // nested blocks (block-in-block) → and leaves (block→block→block)
          nested: [
            {
              blockType: "inner",
              innerText: "Inner text — one block deep (en)",
              innerNote: "Inner note textarea — one block deep (en).",
              innerRich: doc(
                heading("h3", "Inner rich (en)"),
                para(
                  txt("Block-in-block rich text (en) with a "),
                  link("link", "https://payloadcms.com"),
                  txt(".")
                ),
                list("number", "Inner step one (en)", "Inner step two (en)")
              ),
              leaves: [
                {
                  blockType: "leaf",
                  deepText: "Deep text — three blocks deep (en)",
                  // The hardest data-aware case: structurally complex rich text three blocks deep —
                  // headings, mixed inline formatting, a nested list with a link, and a blockquote.
                  deepRich: doc(
                    heading("h2", "Deep heading (en)"),
                    para(
                      txt("Three blocks deep: "),
                      txt("bold", BOLD),
                      txt(", "),
                      txt("italic", ITALIC),
                      txt(", "),
                      txt("code", CODE),
                      txt(" (en).")
                    ),
                    heading("h3", "Nested list (en)"),
                    list(
                      "bullet",
                      "Deep bullet one (en)",
                      list("bullet", "Deep nested A (en)", "Deep nested B (en)"),
                      li(
                        txt("Deep bullet with "),
                        link("a link", "https://payloadcms.com"),
                        txt(" (en)")
                      )
                    ),
                    quote(txt("A deep blockquote with "), txt("emphasis", ITALIC), txt(" (en).")),
                    para(txt("Closing paragraph at the deepest path (en)."))
                  ),
                },
              ],
            },
          ],
        },
      ],
    },
  });
  payload.logger.info(`Seeded playground doc id=${playground.id} (locale=en)`);

  payload.logger.info("Seed complete.");
};

try {
  await run();
  process.exit(0);
} catch (error) {
  // biome-ignore lint/suspicious/noConsole: standalone script — payload logger may be unavailable on failure
  console.error(error);
  process.exit(1);
}

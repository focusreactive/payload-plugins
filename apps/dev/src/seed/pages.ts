import type { RichText } from "./lexical";
import {
  BOLD,
  ITALIC,
  callout,
  cta,
  doc,
  heading,
  li,
  link,
  list,
  para,
  quote,
  term,
  testimonial,
  txt,
} from "./lexical";

export type ImageIds = Record<string, number | string>;

type Hero = {
  blockType: "hero";
  title: string;
  description?: string;
  image?: number | string;
  cta?: { label: string; url: string }[];
};
type Content = { blockType: "content"; content: RichText; image?: number | string };
type Section = Hero | Content;

export type PageSeed = {
  slug: string;
  status: "published" | "draft";
  title: string;
  seoTitle: string;
  metaDescription: string;
  sections: Section[];
};

export type PageTranslation = Omit<PageSeed, "slug" | "status">;

const hero = (
  title: string,
  description: string,
  ctas: [string, string][],
  image?: number | string
): Hero => ({
  blockType: "hero",
  title,
  description,
  ...(image === undefined ? {} : { image }),
  cta: ctas.map(([label, url]) => ({ label, url })),
});

const content = (body: RichText, image?: number | string): Content => ({
  blockType: "content",
  content: body,
  ...(image === undefined ? {} : { image }),
});

export const pagesEn = (img: ImageIds): PageSeed[] => [
  {
    slug: "home",
    status: "published",
    title: "Ship your content in every language",
    seoTitle: "Northwind Localization — content in every language",
    metaDescription:
      "Northwind helps product teams translate, review and publish content across markets without copy-paste between tools.",
    sections: [
      hero(
        "Ship your content in every language",
        "One workspace for writers, translators and reviewers. Draft once, publish everywhere.",
        [
          ["Start a free trial", "/signup"],
          ["Book a demo", "/demo"],
        ],
        img.hero
      ),
      content(
        doc(
          heading("h2", "Why teams switch to Northwind"),
          para(
            "Most localization pipelines still run on spreadsheets and email. Every handoff loses context, and every release waits on the slowest market. Northwind keeps the source, the translations and the review notes in ",
            txt("one place", BOLD),
            "."
          ),
          list(
            "bullet",
            li(txt("Translate in context", BOLD), txt(" — see the page while you edit it.")),
            li(
              txt("Review before publishing", BOLD),
              txt(" — nothing goes live without a second pair of eyes.")
            ),
            li(
              txt("Know what is out of date", BOLD),
              txt(" — when the source changes, the locales that fell behind say so.")
            )
          ),
          callout(
            "info",
            "New in November",
            doc(
              para(
                "Every field now says why it fell behind: the source changed, the last translation came back empty, or the field is new."
              )
            )
          ),
          testimonial(
            "We cut our release cycle for twelve markets from three weeks to four days.",
            "Marta Kowalska",
            "Head of Content, Fieldnote"
          ),
          cta("See pricing", "/pricing")
        ),
        img.product
      ),
      content(
        doc(
          heading("h2", "Built for the way content teams work"),
          para(
            "Editors keep writing in the CMS they know. Northwind plugs into it, reads what changed since the last translation, and only sends that — so you pay for words that moved, not for whole pages."
          ),
          heading("h3", "From draft to every market"),
          list(
            "number",
            "Write the source in your default locale.",
            "Pick the locales to update, or let auto-translate follow every publish.",
            li(txt("Review the drafts — "), txt("nothing is published for you", ITALIC), txt(".")),
            "Publish when each market is ready."
          ),
          quote("Translation is not a step at the end. It is part of writing.")
        ),
        img.workflow
      ),
    ],
  },
  {
    slug: "about",
    status: "published",
    title: "About Northwind",
    seoTitle: "About us — Northwind Localization",
    metaDescription:
      "A small team in Lisbon and Berlin building the localization tool we always wanted.",
    sections: [
      hero(
        "We build the tool we always wanted",
        "Founded in 2021 by a translator, an editor and an engineer who were tired of spreadsheets.",
        [["Meet the team", "/about#team"]],
        img.team
      ),
      content(
        doc(
          heading("h2", "Our story"),
          para(
            "Northwind started as an internal script at a travel publisher that shipped guides in nine languages. When the script outgrew the company, we spun it out."
          ),
          para(
            "Today we serve ",
            txt("140 teams", BOLD),
            " in 23 countries, from two-person studios to public broadcasters."
          ),
          heading("h3", "What we believe"),
          list(
            "bullet",
            "Writers should never wait for tools.",
            "Translators deserve context, not loose strings.",
            list(
              "bullet",
              "Show the page, not a spreadsheet row.",
              "Show what changed, not the whole page."
            ),
            "Nothing is published without a person deciding it."
          ),
          testimonial(
            "Northwind is the first tool our translators asked to keep.",
            "Jonas Becker",
            "Localization Lead, Rundfunk Nord"
          )
        ),
        img.office
      ),
    ],
  },
  {
    slug: "pricing",
    status: "published",
    title: "Pricing",
    seoTitle: "Pricing — Northwind Localization",
    metaDescription:
      "Simple plans that grow with the number of locales you publish, not with your words.",
    sections: [
      hero("Simple, per-locale pricing", "Pay for the markets you publish to. Words are on us.", [
        ["Start free", "/signup"],
        ["Talk to sales", "/contact"],
      ]),
      content(
        doc(
          heading("h2", "Plans"),
          heading("h3", "Starter — free"),
          list("bullet", "Up to 3 locales", "1 workspace", "Community support"),
          heading("h3", "Team — €49 per locale / month"),
          list(
            "bullet",
            "Unlimited workspaces",
            li(
              txt("Auto-translate on publish "),
              term("BYOK", "Bring your own key for the AI provider")
            ),
            "Review workflows and roles"
          ),
          heading("h3", "Enterprise — let's talk"),
          list("bullet", "SSO and audit log", "Dedicated support", "Custom provider and glossary"),
          callout(
            "success",
            "Nonprofits get Team for free",
            doc(para("Write to us from your organisation's address and we will switch your plan."))
          ),
          cta("Compare plans in detail", "/pricing/compare", "secondary")
        )
      ),
    ],
  },
  {
    slug: "features/translation-workflow",
    status: "published",
    title: "Translation workflow",
    seoTitle: "Translation workflow — Northwind",
    metaDescription:
      "Translate whole documents or single fields, see what fell behind, and publish on your schedule.",
    sections: [
      hero(
        "A workflow that follows your content",
        "Translate a document, a field, or a hundred documents at once.",
        [["Watch the 3-minute tour", "/tour"]],
        img.workflow
      ),
      content(
        doc(
          heading("h2", "Whole documents or single fields"),
          para(
            "Open the translations panel on any document to see every locale at a glance: what is up to date, what fell behind the source, and what was never translated."
          ),
          para(
            "Need just the headline? Use the translate button next to a field and pick the locale to pull from."
          ),
          callout(
            "warning",
            "Blocks localized as a whole",
            doc(
              para(
                "If a block list is localized as a whole, each locale owns its own blocks. Translate those from the document, not field by field."
              ),
              list(
                "bullet",
                "Shared block list with localized fields: translate per field.",
                "Localized block list: translate the document."
              )
            )
          ),
          heading("h2", "Bulk translation"),
          para(
            "Select documents in the list, choose the locales, and translate only what is behind — or everything."
          ),
          cta("Try it on your content", "/signup")
        ),
        img.product
      ),
    ],
  },
  {
    slug: "careers",
    status: "published",
    title: "Careers",
    seoTitle: "Careers at Northwind",
    metaDescription: "Join a remote-first team building tools for multilingual content.",
    sections: [
      hero(
        "Work with us",
        "Remote-first, with hubs in Lisbon and Berlin.",
        [["See open roles", "/careers#roles"]],
        img.office
      ),
      content(
        doc(
          heading("h2", "Open roles"),
          list(
            "bullet",
            li(
              link("Senior TypeScript Engineer", "https://example.com/jobs/ts"),
              txt(" — Remote, EU")
            ),
            li(
              link("Product Designer", "https://example.com/jobs/design"),
              txt(" — Lisbon or remote")
            ),
            li(
              link("Localization Specialist (German)", "https://example.com/jobs/l10n"),
              txt(" — Berlin")
            )
          ),
          heading("h3", "How we hire"),
          list(
            "number",
            "A 30-minute intro call.",
            "A paid take-home, no longer than four hours.",
            "Meet the team.",
            "Offer within a week."
          ),
          testimonial(
            "I joined for the product and stayed for the people.",
            "Inês Duarte",
            "Engineer since 2022"
          )
        )
      ),
    ],
  },
  {
    slug: "contact",
    status: "published",
    title: "Contact",
    seoTitle: "Contact Northwind",
    metaDescription: "Questions about plans, security or partnerships? Write to us.",
    sections: [
      hero("Talk to a human", "We answer within one business day.", [
        ["Email sales", "mailto:sales@example.com"],
      ]),
      content(
        doc(
          heading("h2", "Offices"),
          para(txt("Lisbon", BOLD), txt(" — Rua da Prata 112, 1100-420 Lisboa")),
          para(txt("Berlin", BOLD), txt(" — Oranienstraße 25, 10999 Berlin")),
          callout(
            "info",
            "Security questions",
            doc(para("Our security overview and DPA are on the trust page."))
          )
        )
      ),
    ],
  },
  {
    slug: "legal/privacy",
    status: "published",
    title: "Privacy policy",
    seoTitle: "Privacy policy — Northwind",
    metaDescription: "How Northwind collects, uses and protects personal data.",
    sections: [
      content(
        doc(
          heading("h2", "1. Who we are"),
          para(
            "Northwind Localization Lda., Rua da Prata 112, Lisboa, is the controller of the personal data described in this policy."
          ),
          heading("h2", "2. What we collect"),
          list(
            "bullet",
            "Account data: name, email address, organisation.",
            "Usage data: which features you use, aggregated.",
            li(
              txt("Content you translate — "),
              txt("processed only to provide the service", ITALIC),
              txt(".")
            )
          ),
          heading("h2", "3. Your rights"),
          para(
            "You may access, correct or delete your data at any time. Write to privacy@example.com and we will respond within 30 days."
          )
        )
      ),
    ],
  },
  {
    slug: "launch-2027",
    status: "draft",
    title: "Northwind 2.0 is coming",
    seoTitle: "Northwind 2.0 — early access",
    metaDescription:
      "Glossaries, translation memory and a new review experience. Join the waitlist.",
    sections: [
      hero(
        "Northwind 2.0 is coming",
        "Glossaries, translation memory and a review experience rebuilt from scratch.",
        [["Join the waitlist", "/waitlist"]],
        img.hero
      ),
      content(
        doc(
          heading("h2", "What's new"),
          list(
            "bullet",
            li(
              term("Glossary", "Terms that must be translated one way"),
              txt(" — enforced in every locale.")
            ),
            li(
              term("Translation memory", "Reuses earlier translations of the same sentence"),
              txt(" — on by default.")
            ),
            "Side-by-side review with comments."
          ),
          callout(
            "warning",
            "Draft — not announced yet",
            doc(para("Do not publish before the launch date."))
          )
        )
      ),
    ],
  },
];

/** Translations written by hand, so the panel shows locales nobody translated through the plugin. */
export const pageTranslations = (
  img: ImageIds
): Record<string, Record<string, PageTranslation>> => ({
  home: {
    fr: {
      title: "Publiez votre contenu dans toutes les langues",
      seoTitle: "Northwind Localization — du contenu dans toutes les langues",
      metaDescription:
        "Northwind aide les équipes produit à traduire, relire et publier leur contenu sur tous les marchés, sans copier-coller entre les outils.",
      sections: [
        hero(
          "Publiez votre contenu dans toutes les langues",
          "Un seul espace pour les rédacteurs, les traducteurs et les relecteurs. Rédigez une fois, publiez partout.",
          [
            ["Essai gratuit", "/signup"],
            ["Demander une démo", "/demo"],
          ],
          img.hero
        ),
        content(
          doc(
            heading("h2", "Pourquoi les équipes passent à Northwind"),
            para(
              "La plupart des chaînes de localisation tournent encore sur des tableurs et des e-mails. Chaque transmission perd du contexte. Northwind garde la source, les traductions et les notes de relecture ",
              txt("au même endroit", BOLD),
              "."
            ),
            list(
              "bullet",
              li(
                txt("Traduire en contexte", BOLD),
                txt(" — voyez la page pendant que vous la modifiez.")
              ),
              li(
                txt("Relire avant de publier", BOLD),
                txt(" — rien ne part en ligne sans un second regard.")
              ),
              li(
                txt("Savoir ce qui est périmé", BOLD),
                txt(" — quand la source change, les langues en retard le signalent.")
              )
            ),
            testimonial(
              "Nous avons réduit notre cycle de publication pour douze marchés de trois semaines à quatre jours.",
              "Marta Kowalska",
              "Responsable contenu, Fieldnote"
            ),
            cta("Voir les tarifs", "/pricing")
          ),
          img.product
        ),
      ],
    },
    de: {
      title: "Veröffentlichen Sie Ihre Inhalte in jeder Sprache",
      seoTitle: "Northwind Localization — Inhalte in jeder Sprache",
      metaDescription:
        "Northwind hilft Produktteams, Inhalte für alle Märkte zu übersetzen, zu prüfen und zu veröffentlichen.",
      sections: [
        hero(
          "Veröffentlichen Sie Ihre Inhalte in jeder Sprache",
          "Ein Arbeitsbereich für Redaktion, Übersetzung und Prüfung. Einmal schreiben, überall veröffentlichen.",
          [["Kostenlos testen", "/signup"]],
          img.hero
        ),
        content(
          doc(
            heading("h2", "Warum Teams zu Northwind wechseln"),
            para(
              "Die meisten Lokalisierungsprozesse laufen noch über Tabellen und E-Mails. Northwind hält Quelle, Übersetzungen und Prüfnotizen an einem Ort."
            )
          )
        ),
      ],
    },
  },
  about: {
    fr: {
      title: "À propos de Northwind",
      seoTitle: "À propos — Northwind Localization",
      metaDescription:
        "Une petite équipe à Lisbonne et Berlin qui construit l'outil de localisation dont elle rêvait.",
      sections: [
        hero(
          "Nous construisons l'outil dont nous rêvions",
          "Fondée en 2021 par une traductrice, un éditeur et une ingénieure lassés des tableurs.",
          [["Rencontrer l'équipe", "/about#team"]],
          img.team
        ),
        content(
          doc(
            heading("h2", "Notre histoire"),
            para(
              "Northwind est né d'un script interne chez un éditeur de guides de voyage publiés en neuf langues."
            ),
            para("Aujourd'hui, nous accompagnons ", txt("140 équipes", BOLD), " dans 23 pays.")
          ),
          img.office
        ),
      ],
    },
  },
  pricing: {
    de: {
      title: "Preise",
      seoTitle: "Preise — Northwind Localization",
      metaDescription: "Einfache Tarife, die mit Ihren Sprachen wachsen, nicht mit Ihren Wörtern.",
      sections: [
        hero(
          "Einfache Preise pro Sprache",
          "Sie zahlen für die Märkte, in denen Sie veröffentlichen.",
          [["Kostenlos starten", "/signup"]]
        ),
        content(
          doc(
            heading("h2", "Tarife"),
            heading("h3", "Starter — kostenlos"),
            list("bullet", "Bis zu 3 Sprachen", "1 Arbeitsbereich"),
            heading("h3", "Team — 49 € pro Sprache / Monat"),
            list(
              "bullet",
              "Unbegrenzte Arbeitsbereiche",
              "Automatische Übersetzung beim Veröffentlichen"
            )
          )
        ),
      ],
    },
  },
});

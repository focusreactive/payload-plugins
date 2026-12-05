import type { RichText } from "./lexical";
import {
  BOLD,
  CODE,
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

export type ArticleSeed = {
  title: string;
  content: RichText;
  translations?: Record<string, RichText>;
};

export const articles: ArticleSeed[] = [
  {
    title: "How we translate 40,000 words a week without a spreadsheet",
    content: doc(
      para(
        "Two years ago our content calendar lived in a spreadsheet with 31 columns. Every column was a market, and every cell was a status someone forgot to update."
      ),
      heading("h2", "The problem with status columns"),
      para(
        "A status column tells you what someone said last Tuesday. It does not tell you that the English headline changed on Thursday, and that the German one is now wrong."
      ),
      callout(
        "warning",
        "The silent failure",
        doc(
          para(
            "A translation that was right yesterday can be wrong today without anyone touching it."
          ),
          list(
            "bullet",
            "The source moved.",
            "Nobody re-translated.",
            "The old text is still live."
          )
        )
      ),
      heading("h2", "What we do instead"),
      list(
        "number",
        li(
          txt("Record what each translation was made from", BOLD),
          txt(" — a fingerprint of every source field.")
        ),
        li(txt("Compare on read", BOLD), txt(" — the panel shows which fields moved since.")),
        li(txt("Translate only those", BOLD), txt(" — the rest stays as reviewed."))
      ),
      testimonial(
        "We stopped asking 'is German up to date?' because the screen answers it.",
        "Priya Raman",
        "Managing Editor"
      ),
      para(
        "If you want to try the same workflow, ",
        link("start a trial", "https://example.com/signup"),
        "."
      )
    ),
    translations: {
      de: doc(
        para(
          "Vor zwei Jahren lebte unser Redaktionskalender in einer Tabelle mit 31 Spalten. Jede Spalte war ein Markt, jede Zelle ein Status, den jemand vergessen hatte."
        ),
        heading("h2", "Das Problem mit Statusspalten"),
        para(
          "Eine Statusspalte sagt, was jemand letzten Dienstag behauptet hat — nicht, dass sich die englische Überschrift am Donnerstag geändert hat."
        )
      ),
    },
  },
  {
    title: "A field guide to localized blocks",
    content: doc(
      para(
        "Payload lets you localize a block list as a whole, or keep one list and localize the fields inside it. The choice changes how translation works."
      ),
      heading("h2", "Localized as a whole"),
      para(
        "Each locale owns its own blocks. Reordering in English does not reorder German. Good for markets that tell different stories."
      ),
      heading("h2", "Shared list, localized fields"),
      para(
        "One structure, translated values. Good when every market shows the same page in its own words. Use ",
        txt("localized: true", CODE),
        " on the fields, not on the list."
      ),
      callout(
        "info",
        "Rule of thumb",
        doc(
          para(
            "Same layout everywhere? Share the list. Different layouts per market? Localize the list."
          ),
          list(
            "bullet",
            "Landing pages per market → localized list.",
            "Documentation → shared list.",
            list("bullet", "Code samples stay identical.", "Prose is translated.")
          )
        )
      ),
      cta("Read the docs", "https://payloadcms.com/docs", "secondary")
    ),
  },
  {
    title: "Glossaries: the cheapest quality win in localization",
    content: doc(
      para(
        "Nothing makes a product look unprofessional faster than the same feature named three ways in one market. A glossary fixes that for the price of a table."
      ),
      heading("h2", "What goes in"),
      list(
        "bullet",
        li(
          txt("Product names — "),
          term("Workspace", "A team's shared space for documents"),
          txt(" is never translated.")
        ),
        li(txt("UI labels — "), txt("Publish", ITALIC), txt(" must match the button.")),
        "Legal terms that have one approved translation."
      ),
      quote(
        "A glossary is a promise to your readers that words mean the same thing on every page."
      ),
      heading("h3", "Keep it short"),
      para("Start with fifty terms. A glossary nobody reads protects nothing.")
    ),
  },
  {
    title: "Auto-translate on publish: when it helps and when it hurts",
    content: doc(
      para(
        "Auto-translate runs when the source is published. It is perfect for news and release notes, and risky for legal pages."
      ),
      heading("h2", "Where it shines"),
      list(
        "bullet",
        "Release notes that go out daily.",
        "Status pages.",
        "Support articles with a review queue."
      ),
      heading("h2", "Where to switch it off"),
      list(
        "bullet",
        "Contracts and policies.",
        "Marketing copy with puns.",
        "Anything a lawyer signs."
      ),
      callout(
        "success",
        "Our setup",
        doc(
          para(
            "Articles and the playground auto-translate into German, French and Spanish. Pages are translated by hand from the panel."
          )
        )
      ),
      testimonial(
        "Auto-translate gave us a first draft in every market before the coffee was ready.",
        "Lucas Moreau",
        "Support Lead"
      )
    ),
    translations: {
      fr: doc(
        para(
          "La traduction automatique se lance à la publication de la source. Parfaite pour les actualités, risquée pour les pages juridiques."
        ),
        heading("h2", "Là où elle brille"),
        list(
          "bullet",
          "Notes de version quotidiennes.",
          "Pages de statut.",
          "Articles d'aide relus."
        )
      ),
    },
  },
  {
    title: "Release notes — November",
    content: doc(
      heading("h2", "New"),
      list(
        "bullet",
        li(txt("Fields say why they are behind", BOLD), txt(" in the document panel.")),
        li(txt("Each locale's row", BOLD), txt(" summarises the same tags with counts.")),
        "Hover a tag, or open the explanation, to read what it means."
      ),
      heading("h2", "Fixed"),
      list(
        "bullet",
        "A locale translated from French no longer reads as behind forever.",
        "The list and the panel show the same failed run."
      ),
      callout(
        "info",
        "Upgrading",
        doc(para("No migration is needed. Reload the admin after deploying."))
      )
    ),
  },
  {
    title: "Interview: building a newsroom in nine languages",
    content: doc(
      para(
        "Rundfunk Nord publishes in nine languages for refugees and newcomers. We spoke to their localization lead about speed, trust and tooling."
      ),
      heading("h3", "How fast does a story go out?"),
      para("Breaking news: twenty minutes in all nine languages. Features: same day."),
      heading("h3", "What changed with Northwind?"),
      para(
        "The translators see the article, not a list of strings. And when the editor fixes a quote, they see exactly which paragraph moved."
      ),
      testimonial(
        "Our translators finally work on journalism, not on copy-paste.",
        "Jonas Becker",
        "Localization Lead, Rundfunk Nord"
      ),
      cta("Read more customer stories", "/customers", "secondary")
    ),
  },
  {
    title: "Five mistakes we made with machine translation",
    content: doc(
      list(
        "number",
        li(
          txt("Translating everything every time. ", BOLD),
          txt("We paid for unchanged paragraphs for a year.")
        ),
        li(
          txt("No review step. ", BOLD),
          txt("A product name was translated literally in Spanish.")
        ),
        li(
          txt("Ignoring rich text structure. ", BOLD),
          txt("Links and bold text came back flattened.")
        ),
        li(
          txt("One prompt for all markets. ", BOLD),
          txt("Formal German and informal Brazilian Portuguese need different tones.")
        ),
        li(txt("No glossary. ", BOLD), txt("See the article on glossaries."))
      ),
      quote("Machine translation is a draft. Treat it like one.")
    ),
  },
  {
    title: "Designing a translation panel people actually open",
    content: doc(
      para("We redesigned the translations panel four times. Here is what survived."),
      heading("h2", "One row per locale"),
      para("Each row answers one question: can I publish this locale, and if not, why?"),
      heading("h2", "Status before actions"),
      list("bullet", "Up to date.", "N fields behind.", "Not translated.", "Written by hand."),
      callout(
        "info",
        "What we removed",
        doc(
          para(
            "Percentages. Nobody knows what '73% translated' means for a page with a hero and a footer."
          )
        )
      )
    ),
  },
  {
    title: "Security at Northwind",
    content: doc(
      para("Your content is your business. Here is how we keep it that way."),
      list(
        "bullet",
        "Data stays in the EU (Frankfurt).",
        "Encryption at rest and in transit.",
        li(
          txt("Bring your own AI key — "),
          txt("we never train on your content", ITALIC),
          txt(".")
        ),
        "SSO and audit log on Enterprise."
      ),
      cta("Download the security overview", "/trust", "secondary")
    ),
  },
  {
    title: "One source, many markets",
    content: doc(
      para(
        "Every translation is made from one original. When two locales translate each other, nobody can say which one is right, and both look out of date forever."
      ),
      callout(
        "success",
        "What this needs from the tool",
        doc(
          para(
            "The original is fixed per collection. A locale is always measured against it, never against another translation."
          )
        )
      )
    ),
  },
];

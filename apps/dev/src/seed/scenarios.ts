import { type RichText, doc, para } from "./lexical";
import { deepNestSample } from "./playground";

// One document per user scenario in packages/payload-plugin-translator/scenarios, so the scenarios
// run in any order on one seeded database. Seeded only with SEED_SCENARIOS=1.

type ScenarioPage = {
  id: string;
  status: "published" | "draft";
  /** Written by hand into this locale, so the panel meets a locale it did not translate. */
  handWritten?: "fr";
};

const page = (id: string, extra: Partial<ScenarioPage> = {}): ScenarioPage => {
  return { id, status: "published", ...extra };
};

export const scenarioPages: ScenarioPage[] = [
  ...["A03", "A04", "A05", "A07", "A09", "A10", "A11", "A12"].map((id) => page(id)),
  page("A06", { status: "draft" }),
  page("A08", { handWritten: "fr" }),
  ...["D01", "D02", "D03", "D04"].map((id) => page(id)),
  ...["G01", "G02", "G03"].map((id) => page(id)),
  page("G04", { handWritten: "fr" }),
  ...["H01", "H02", "H03", "H05", "H06"].map((id) => page(id)),
  ...["I01", "I02", "I03"].map((id) => page(id)),
  page("J01"),
];

export const scenarioPageData = ({ id, status }: ScenarioPage) => {
  const title = `Scenario ${id}`;
  return {
    slug: `scenario-${id.toLowerCase()}`,
    _status: status,
    title,
    seoTitle: `${title} SEO`,
    metaDescription: `Meta description of scenario ${id}.`,
    sections: [{ blockType: "hero" as const, title: `${title} hero` }],
  };
};

export const handWrittenTitle = (id: string): string => {
  return `Écrit à la main ${id}`;
};

export const scenarioArticles: { title: string; content: RichText }[] = [
  "C01",
  "C02",
  "C03",
  "C04",
  "C05",
  "C06",
  "C07",
  "C08",
  "F01",
  "F02",
  "F03",
  "F04",
].map((id) => ({ title: `Scenario ${id}`, content: doc(para(`Body of scenario ${id}.`)) }));

export const scenarioPlaygrounds = ["E01", "E02", "E03", "E04", "E05"].map((id) => ({
  ...deepNestSample,
  title: `Scenario ${id}`,
}));

import { languageCodeOf, registerResearcher } from "./researcherAdapter";

const loaded = new Set<string>(["en"]);

async function importResearcherModule(lang: string): Promise<unknown> {
  try {
    return await import(
      /* @vite-ignore */ `yoastseo/build/languageProcessing/languages/${lang}/Researcher`
    );
  } catch {
    return null;
  }
}

export async function ensureLanguagePack(locale: string, supported: string[]): Promise<void> {
  const lang = languageCodeOf(locale);

  if (lang === "en" || loaded.has(lang) || !supported.includes(lang)) return;

  const researcherModule = await importResearcherModule(lang);

  if (researcherModule === null) return;

  registerResearcher(lang, researcherModule);

  loaded.add(lang);
}

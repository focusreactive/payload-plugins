import { fenceUntrusted, UNTRUSTED_NOTICE } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import type { AnalysisResult, CategoryResult } from "../../engine/types/analysis";
import { buildInput } from "../../components/SeoDrawer/buildInput";
import { sanitizeStoredKeyphrases, type StoredKeyphrase } from "../../keyphrases/stored";
import { readDocId } from "../../keyphrases/docTarget";
import { en } from "../../translations/messages/en";
import { createTranslator } from "../../translations/translate";
import type { SeoCollectionConfig, SeoPluginOptions } from "../../types/config";
import { extractContentHtml } from "../extractContent";
import { invalidRequest, readObject } from "../http";
import { resolveLocale } from "../keyphrases/authorize";
import { findRow } from "../keyphrases/rows";
import type { DocRef, KeyphraseScope, SeoGuard } from "../keyphrases/types";
import {
  collectionParameter,
  docIdParameter,
  keyphrasesParameter,
  localeParameter,
} from "../mcp/parameters";

const translate = createTranslator("en", undefined);

const toCategory = ({ ringScore, status, checks }: CategoryResult) => ({
  score: ringScore,
  status,
  checks: checks.map(({ id, status: checkStatus, score, recommendation }) => ({
    id,
    status: checkStatus,
    score,
    ...(recommendation
      ? { recommendation: translate(recommendation.key, recommendation.vars) }
      : {}),
  })),
});

const toReport = (result: AnalysisResult) => ({
  seoScore: result.overall.seoScore,
  status: result.overall.status,
  keyphrase: fenceUntrusted(result.keyphraseText),
  ...(result.keyphraseText.trim() ? { keyphraseChecks: toCategory(result.keyphrase) } : {}),
  relatedKeyphrases: result.relatedKeyphrases.map(({ text, result: related }) => ({
    text: fenceUntrusted(text),
    ...toCategory(related),
  })),
  onPage: toCategory(result.onPage),
  readability: toCategory(result.readability),
  inclusive: {
    score: result.inclusive.ringScore,
    status: result.inclusive.status,
    flagged: result.inclusive.categories.reduce((sum, { flags }) => sum + flags.length, 0),
  },
  vitals: {
    words: result.vitals.words,
    sentences: result.vitals.sentences,
    paragraphs: result.vitals.paragraphs,
    images: result.vitals.images,
    videos: result.vitals.videos,
    readingTimeMinutes: result.vitals.readingTimeMinutes,
  },
  serp: {
    ...result.serp,
    title: fenceUntrusted(result.serp.title),
    description: fenceUntrusted(result.serp.description),
  },
  untrustedText: UNTRUSTED_NOTICE,
});

function readAnalysisInput(raw: unknown, guard: SeoGuard) {
  const body = readObject(raw);
  const { locale, keyphrases } = body;
  if (!(locale === undefined || typeof locale === "string")) return invalidRequest();
  if (!(keyphrases === undefined || Array.isArray(keyphrases))) return invalidRequest();

  return {
    collection: guard.slug(body.collection),
    id: readDocId(body.id) ?? invalidRequest(),
    locale,
    keyphrases: keyphrases === undefined ? undefined : sanitizeStoredKeyphrases(keyphrases),
  };
}

async function storedKeyphrases(
  guard: SeoGuard,
  req: PayloadRequest,
  ref: DocRef
): Promise<StoredKeyphrase[]> {
  const row = await findRow((reason) => guard.system(req, reason), ref);

  return sanitizeStoredKeyphrases(row?.keyphrases);
}

export function registerAnalysisTool(
  guard: SeoGuard,
  options: SeoPluginOptions,
  scope: KeyphraseScope,
  indexed: boolean
): void {
  const readable = options.collections.filter(
    (
      collection
    ): collection is SeoCollectionConfig &
      Required<Pick<SeoCollectionConfig, "serverExtractContent">> =>
      Boolean(collection.serverExtractContent)
  );
  if (readable.length === 0) return;

  guard.tool({
    name: "getAnalysis",
    capability: "viewKeyphrases",
    description:
      "Runs the SEO analysis the editor panel shows on the saved or draft document: score, keyphrase, on-page, readability and inclusive checks with recommendations. Read the seo skill first.",
    parameters: {
      collection: collectionParameter(readable.map((c) => c.slug)),
      id: docIdParameter,
      locale: localeParameter,
      keyphrases: keyphrasesParameter.optional(),
    },
    input: (raw) => readAnalysisInput(raw, guard),
    handler: async ({ input, caller, req }) => {
      const seoCollection = readable.find(({ slug }) => slug === input.collection);
      if (!seoCollection) return invalidRequest();

      const locale = resolveLocale(req, input.locale, scope);
      const doc = await caller.findByID({
        collection: input.collection,
        id: input.id,
        locale,
        depth: 0,
        draft: true,
      });
      const ref = { collection: input.collection, docId: String(doc.id), locale };
      const keyphrases =
        input.keyphrases ?? (indexed ? await storedKeyphrases(guard, req, ref) : []);

      const contentHtml = await extractContentHtml(
        req,
        seoCollection.serverExtractContent,
        doc,
        locale
      );
      const analysisInput = buildInput({
        values: doc,
        contentHtml,
        locale,
        keyphrases,
        fields: seoCollection.fields ?? {},
        site: { name: options.site?.name ?? "", baseUrl: options.site?.baseUrl ?? "" },
      });
      const { ensureLanguagePack } = await import("../../engine/languagePacks");
      const { runAnalysis } = await import("../../engine/runAnalysis");
      await ensureLanguagePack(analysisInput.locale, [...scope.locales]);

      return toReport(runAnalysis(analysisInput, options.thresholds));
    },
  });
}

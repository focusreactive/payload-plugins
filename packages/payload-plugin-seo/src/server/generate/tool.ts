import { fenceUntrusted, GuardError, UNTRUSTED_NOTICE } from "@focus-reactive/payload-plugin-guard";
import { z } from "zod";
import { MAX_TOOL_CONTENT_CHARS } from "../../constants";
import { getResolvedThresholds } from "../../config";
import { generationRange } from "../../measure/fieldRanges";
import type { ContentExtractor, SeoPluginOptions } from "../../types/config";
import { extractContentHtml } from "../extractContent";
import { invalidRequest, readObject } from "../http";
import type { SeoGuard } from "../keyphrases/types";
import { collectionParameter, docIdParameter, localeParameter } from "../mcp/parameters";
import {
  authorizeGeneration,
  type GenerateTarget,
  type GenerationContext,
  generateText,
  readGenerateTarget,
} from "./endpoint";

const FIELD_OF_KIND = { title: "seoTitle", description: "metaDescription" } as const;

export function registerGenerateTool(
  guard: SeoGuard,
  options: SeoPluginOptions,
  apiKey: string
): void {
  guard.tool({
    name: "generate",
    capability: "generate",
    description:
      "Writes a meta title or meta description with an external AI provider. It costs money on every call and saves nothing: show the text to the user and save it only after they agree. Read the seo skill first.",
    parameters: {
      kind: z.enum(["title", "description"]),
      collection: collectionParameter(options.collections.map((c) => c.slug)),
      id: docIdParameter.optional(),
      locale: localeParameter,
      contentHtml: z.string().max(MAX_TOOL_CONTENT_CHARS).optional(),
    },
    input: (raw) => {
      const body = readObject(raw);
      const { contentHtml } = body;
      if (!(contentHtml === undefined || typeof contentHtml === "string")) return invalidRequest();

      return { ...readGenerateTarget(body, guard), contentHtml };
    },
    handler: async ({ input, caller, req }) => {
      const context = { req, caller, options, apiKey };
      await authorizeGeneration(context, input);

      const seoCollection = options.collections.find(({ slug }) => slug === input.collection);
      const contentHtml = await contentOf(context, input, seoCollection?.serverExtractContent);
      const { text } = await generateText(context, {
        ...input,
        contentHtml,
        range: generationRange(input.kind, getResolvedThresholds()),
      });
      const field = seoCollection?.fields?.[FIELD_OF_KIND[input.kind]];

      return {
        text: fenceUntrusted(text),
        ...(field ? { field } : {}),
        untrustedText: UNTRUSTED_NOTICE,
      };
    },
  });
}

async function contentOf(
  context: GenerationContext,
  input: GenerateTarget & { contentHtml?: string },
  extractor: ContentExtractor | undefined
): Promise<string> {
  if (input.contentHtml !== undefined) return input.contentHtml;
  if (!(extractor && input.id)) {
    throw new GuardError(400, "Pass contentHtml: this document cannot be read for content");
  }
  const doc = await context.caller.findByID({
    collection: input.collection,
    id: input.id,
    locale: input.locale,
    depth: 0,
    draft: true,
  });

  return extractContentHtml(context.req, extractor, doc, input.locale);
}

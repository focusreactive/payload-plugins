import { principalOf } from "@focus-reactive/payload-plugin-guard";
import type { FieldHook, PayloadRequest } from "payload";
import { getPluginConfig, getResolvedThresholds } from "../config";
import { PLUGIN_NAME } from "../constants";
import type { SeoCollectionConfig, SeoPluginOptions } from "../types/config";
import { generationRange } from "../measure/fieldRanges";
import type { RangeOverride } from "../measure/measure";
import { resolveApiKey } from "../server/generate/apiKey";
import { extractContentHtml } from "../server/extractContent";
import { generateForField } from "../server/generate/generateForField";
import { takeGenerationSlot } from "../server/generate/throttle";
import type { SeoFieldKind } from "../server/generate/prompts";

const CONTEXT_KEY = "__fr_seo_content__";

function isEmpty(v: unknown): boolean {
  return typeof v !== "string" || v.trim().length === 0;
}

async function mayGenerate(req: PayloadRequest, config: SeoPluginOptions): Promise<boolean> {
  if (!req.user) return false;

  const principal = await principalOf(req);
  if (principal.kind !== "panel" || (await config.access.generate({ req })) !== true) return false;

  return takeGenerationSlot(req.user);
}

export function makeGenerateOnPublishHook(args: {
  kind: SeoFieldKind;
  range: RangeOverride | undefined;
}): FieldHook {
  return async ({ value, data, collection, req, operation }) => {
    if (!isEmpty(value)) return value;
    if (operation !== "create" && operation !== "update") return value;

    const status = (data as { _status?: string } | undefined)?._status;
    if (status && status !== "published") return value;

    const config = getPluginConfig();
    const apiKey = resolveApiKey(config.generation);
    if (!apiKey) return value;

    const slug = collection?.slug;
    const seoCfg = config.collections.find((c: SeoCollectionConfig) => c.slug === slug);
    const extractor = seoCfg?.serverExtractContent;
    if (!extractor || !slug) return value;
    if (!(await mayGenerate(req, config))) return value;

    try {
      const localeCode = typeof req.locale === "string" ? req.locale : undefined;

      const bucket = (req.context[CONTEXT_KEY] ??= {}) as Record<string, string>;
      const cacheKey = `${slug}:${localeCode ?? ""}`;
      let contentHtml = bucket[cacheKey];
      if (contentHtml === undefined) {
        contentHtml = await extractContentHtml(
          req,
          extractor,
          data as Record<string, unknown>,
          localeCode
        );
        bucket[cacheKey] = contentHtml;
      }

      return await generateForField({
        kind: args.kind,
        contentHtml,
        range: generationRange(args.kind, getResolvedThresholds(), args.range),
        locale: localeCode,
        config: config.generation ?? {},
        apiKey,
      });
    } catch (err) {
      req.payload.logger.error(
        `[${PLUGIN_NAME}] on-publish generation failed: ${(err as Error).message}`
      );

      return value;
    }
  };
}

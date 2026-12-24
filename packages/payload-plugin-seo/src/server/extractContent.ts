import { caller as callerOf } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import {
  compact,
  heading,
  html,
  image,
  link,
  paragraph,
  richText,
  video,
} from "../content/schema/helpers";
import { serialize } from "../content/schema/serialize";
import type { ContentExtractor, ContentHelpers, ExtractToolkit } from "../types/config";
import { createServerResolveDocs } from "./generate/serverResolveDocs";

const helpers: ContentHelpers = {
  heading,
  paragraph,
  link,
  image,
  video,
  html,
  richText,
  compact,
};

export async function extractContentHtml(
  req: PayloadRequest,
  extractor: ContentExtractor,
  values: Record<string, unknown>,
  locale: string | undefined
): Promise<string> {
  const toolkit: ExtractToolkit = {
    resolveDocs: createServerResolveDocs(callerOf(req), locale),
    helpers,
  };

  return serialize(await extractor(values, { locale }, toolkit));
}

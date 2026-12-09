import type { CollectionSlug, Where } from "payload";
import { z } from "zod";

import type { Locale } from "@/lib/types";

import type { BaseDocument, McpTool } from "../../types";
import type { McpToolsRegistry } from "../index";
import { buildDocumentsContent } from "./buildDocumentsContent";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

// Payload treats limit 0 as "no limit", so the floor is 1.
const boundedLimit = (limit: number | undefined) =>
  Number.isFinite(limit)
    ? Math.min(Math.max(Math.trunc(limit as number), 1), MAX_LIMIT)
    : DEFAULT_LIMIT;

const parseWhere = (where: string | undefined): { value?: Where; error?: string } => {
  if (!where) return {};
  try {
    return { value: JSON.parse(where) as Where };
  } catch (error) {
    return {
      error: `Error: invalid where JSON - ${error instanceof Error ? error.message : String(error)}`,
    };
  }
};

export function createGetAllDocumentsTool(
  registry: McpToolsRegistry,
  knownCollections: Set<CollectionSlug>
): McpTool {
  const knownSlugs = [...knownCollections].join(", ");

  return {
    description: `List collection documents as a formatted summary. Specify collectionSlug (one of: ${knownSlugs}). Returns only scalar summary fields plus admin URL and public URL (where applicable). Objects, relations, arrays, and rich text are omitted from the list output. To get full details for a document, call getDocument with its ID. The response is pre-formatted Markdown — output it verbatim without reformatting or summarizing.`,
    handler: async (args, req) => {
      const { collectionSlug, limit, page, locale, where } = args as {
        collectionSlug: string;
        limit?: number;
        page?: number;
        locale?: Locale;
        where?: string;
      };

      const config = registry.collections[collectionSlug as CollectionSlug];
      if (!config) {
        return {
          content: [
            {
              text: `Error: unknown collectionSlug "${collectionSlug}". Known collections: ${knownSlugs}`,
              type: "text",
            },
          ],
        };
      }

      const parsedWhere = parseWhere(where);
      if (parsedWhere.error) {
        return { content: [{ text: parsedWhere.error, type: "text" }] };
      }

      const collection = collectionSlug as CollectionSlug;

      const result = await req.payload.find({
        collection,
        depth: 0,
        limit: boundedLimit(limit),
        locale,
        overrideAccess: false,
        page,
        req,
        where: parsedWhere.value,
      });

      const { docs, totalDocs, page: currentPage, limit: effectiveLimit } = result;

      const content = buildDocumentsContent({
        buildUrl: config.buildUrl,
        collection,
        docs: docs as BaseDocument[],
        limit: effectiveLimit,
        locale,
        page: currentPage,
        payload: req.payload,
        tableFields: config.tableFields,
        titleField: config.titleField,
        totalDocs,
      });

      return { content };
    },
    name: "getAllDocuments",
    parameters: {
      collectionSlug: z.string().describe(`The collection slug. One of: ${knownSlugs}`),
      limit: z
        .number()
        .optional()
        .describe(`Max documents to return (default ${DEFAULT_LIMIT}, at most ${MAX_LIMIT})`),
      locale: z
        .string()
        .optional()
        .describe('Locale code, e.g. "en" or "es". Omit to use the default locale.'),
      page: z.number().optional().describe("Page number for pagination"),
      where: z
        .string()
        .optional()
        .describe(
          'Payload where clause as a JSON string, e.g. \'{"_status":{"equals":"published"}}\''
        ),
    },
  };
}

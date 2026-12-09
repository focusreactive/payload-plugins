import { z } from "zod";
import type { CollectionSlug, Where } from "payload";

const MOST_SEARCH_CHARACTERS = 500;
const MOST_SORT_CHARACTERS = 200;

const isWhere = (value: unknown): value is Where =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const ViewDocumentsInputSchema = z.object({
  collection_slug: z.string().nonempty(),
});

export const ViewDocumentsQuerySchema = z.object({
  where: z.custom<Where>(isWhere).optional(),
  search: z.string().max(MOST_SEARCH_CHARACTERS).optional(),
  sort: z.string().max(MOST_SORT_CHARACTERS).optional(),
  page: z.number().int().min(1).optional(),
  limit: z.number().int().min(1).optional(),
  locale: z.string().nonempty(),
});

export type GetViewDocumentsConfig = {
  availableCollections: Set<CollectionSlug>;
  maxDocumentsPerRequest: number;
};

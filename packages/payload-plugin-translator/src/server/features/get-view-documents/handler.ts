import type { z } from "zod";
import { combineWhereConstraints, mergeListSearchAndWhere } from "payload/shared";
import type { PayloadRequest, SanitizedCollectionConfig } from "payload";

import { ID_AS_TITLE, type ViewDocuments } from "../../../types/wire/ViewDocuments.js";
import { ServerResponse } from "../../shared/index.js";
import { NOT_MANAGED, NO_LOCALIZATION } from "../../shared/http/readRefusals.js";
import { isCollectionAvailable, readLocales } from "../_lib/index.js";

import {
  ViewDocumentsInputSchema,
  ViewDocumentsQuerySchema,
  type GetViewDocumentsConfig,
} from "./model.js";

const PAYLOAD_DEFAULT_LIST_LIMIT = 10;

const titleOf = (doc: Record<string, unknown>, titleField: string): string | null => {
  const title = doc[titleField];
  return typeof title === "string" && title !== "" ? title : null;
};

export class GetViewDocumentsHandler {
  private readonly config: GetViewDocumentsConfig;

  constructor(config: GetViewDocumentsConfig) {
    this.config = config;
  }

  async handle(req: PayloadRequest): Promise<Response> {
    const params = ViewDocumentsInputSchema.safeParse(req.routeParams);
    if (params.error) return ServerResponse.validationError(params.error.issues);

    const query = ViewDocumentsQuerySchema.safeParse(await req.json?.());
    if (query.error) return ServerResponse.validationError(query.error.issues);

    const slug = isCollectionAvailable(
      params.data.collection_slug,
      this.config.availableCollections
    );
    const collectionConfig = req.payload.config.collections.find((one) => one.slug === slug);
    if (!slug || !collectionConfig) return ServerResponse.badRequest(NOT_MANAGED);

    const locales = readLocales(req);
    if (!locales) return ServerResponse.badRequest(NO_LOCALIZATION);

    const { locale } = query.data;
    if (!locales.configured.includes(locale)) {
      return ServerResponse.badRequest(`"${locale}" is not a locale of this project.`);
    }

    req.locale = locale;
    const where = await this.listWhere(req, collectionConfig, query.data);
    const titleField = collectionConfig.admin?.useAsTitle ?? ID_AS_TITLE;
    const limit = this.config.maxDocumentsPerRequest;

    // security-allow local-api: the list's own read, as the caller — overrideAccess is off and the user is the request's, so the host's read rule decides what comes back
    const found = await req.payload.find({
      collection: slug,
      depth: 0,
      draft: true,
      fallbackLocale: false,
      locale,
      overrideAccess: false,
      user: req.user,
      req,
      page: 1,
      limit,
      sort: query.data.sort,
      select: { [titleField]: true },
      where,
    });

    const view: ViewDocuments = {
      total: found.totalDocs,
      docs:
        found.totalDocs > limit
          ? null
          : found.docs.map((doc) => ({
              id: String(doc.id),
              title: titleField === ID_AS_TITLE ? null : titleOf(doc, titleField),
            })),
    };
    return ServerResponse.success(view);
  }

  private async listWhere(
    req: PayloadRequest,
    collectionConfig: SanitizedCollectionConfig,
    query: z.infer<typeof ViewDocumentsQuerySchema>
  ) {
    const baseFilter = collectionConfig.admin?.baseFilter ?? collectionConfig.admin?.baseListFilter;
    const sort =
      query.sort ??
      (typeof collectionConfig.defaultSort === "string" ? collectionConfig.defaultSort : "");
    const constraint = await baseFilter?.({
      limit:
        query.limit ??
        collectionConfig.admin?.pagination?.defaultLimit ??
        PAYLOAD_DEFAULT_LIST_LIMIT,
      page: query.page ?? 1,
      req,
      sort,
    });
    return mergeListSearchAndWhere({
      collectionConfig,
      search: query.search ?? "",
      where: combineWhereConstraints([query.where, constraint ?? undefined]),
    });
  }
}

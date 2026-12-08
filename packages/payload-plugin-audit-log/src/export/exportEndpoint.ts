import type { Caller, Guard, PanelHandlerArgs } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, PayloadRequest, Where } from "payload";
import { mergeListSearchAndWhere } from "payload/shared";
import {
  type AuditCapability,
  MAX_EXPORT_ROWS,
  MAX_EXPORT_SEARCH_LENGTH,
  MAX_WHERE_PATHS,
} from "../constants";
import { recordAuditEvent } from "../core/writeEvent";
import type { ResolvedOptions } from "../options";
import { isRecord } from "../utils/isRecord";
import { whereFieldPaths } from "../utils/whereFieldPaths";
import { csvHeader, csvRows, ndjsonRows } from "./serialize";

type ExportFormat = "csv" | "ndjson";
type ExportQuery = { format: ExportFormat; where: Where; search: string };
type Row = { id: number | string; occurredAt: string };
type Page = { docs: Row[]; hasMore: boolean };

const PAGE_SIZE = 1000;

const CONTENT_TYPE_BY_FORMAT: Record<ExportFormat, string> = {
  csv: "text/csv; charset=utf-8",
  ndjson: "application/x-ndjson",
};

const parseExportQuery = (raw: unknown): ExportQuery => {
  const query = isRecord(raw) ? raw : {};
  const search = typeof query.search === "string" ? query.search : "";
  if (search.length > MAX_EXPORT_SEARCH_LENGTH) throw new Error("search is too long");
  return {
    format: query.format === "ndjson" ? "ndjson" : "csv",
    where: isRecord(query.where) ? (query.where as Where) : {},
    search,
  };
};

const olderThan = (row: Row): Where => ({
  or: [
    { occurredAt: { less_than: row.occurredAt } },
    { and: [{ occurredAt: { equals: row.occurredAt } }, { id: { less_than: row.id } }] },
  ],
});

function listWhere(req: PayloadRequest, slug: string, { where, search }: ExportQuery): Where {
  const collection = req.payload.collections[slug as CollectionSlug];
  if (!collection) return where;
  return mergeListSearchAndWhere({ collectionConfig: collection.config, search, where });
}

export function createPageReader(caller: Caller, slug: string, where: Where, pageSize = PAGE_SIZE) {
  return async (after?: Row): Promise<Page> => {
    const { docs } = await caller.find({
      collection: slug as CollectionSlug,
      where: after ? { and: [where, olderThan(after)] } : where,
      sort: ["-occurredAt", "-id"],
      limit: pageSize + 1,
      depth: 0,
      pagination: false,
    });
    const rows = docs as unknown as Row[];
    return { docs: rows.slice(0, pageSize), hasMore: rows.length > pageSize };
  };
}

function streamPages(
  firstPage: Page,
  readPageAfter: (row?: Row) => Promise<Page>,
  format: ExportFormat
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const serialize = format === "csv" ? csvRows : ndjsonRows;
  let page = firstPage;
  let rowsSent = 0;
  let headerSent = false;

  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        if (headerSent) {
          page = await readPageAfter(page.docs.at(-1));
        } else {
          headerSent = true;
          if (format === "csv") controller.enqueue(encoder.encode(csvHeader()));
        }
        const docs = page.docs.slice(0, MAX_EXPORT_ROWS - rowsSent);
        rowsSent += docs.length;
        controller.enqueue(encoder.encode(serialize(docs)));
        if (!page.hasMore || rowsSent >= MAX_EXPORT_ROWS) controller.close();
      } catch (error) {
        controller.error(error);
      }
    },
  });
}

export const registerExportEndpoint = (guard: Guard<AuditCapability>, opts: ResolvedOptions) =>
  guard.endpoint({
    kind: "panel",
    capability: "export",
    channels: ["session", "api-key"],
    method: "get",
    path: "/export",
    input: parseExportQuery,
    handler: async ({ input, req, caller }: PanelHandlerArgs<ExportQuery>) => {
      const where = listWhere(req, opts.slug, input);
      const readPageAfter = createPageReader(caller, opts.slug, where);
      const firstPage = await readPageAfter();

      await recordAuditEvent(req, opts, {
        action: "audit.export",
        target: { kind: "audit", slug: opts.slug },
        metadata: {
          format: input.format,
          whereFields: whereFieldPaths(where).slice(0, MAX_WHERE_PATHS),
          maxRows: MAX_EXPORT_ROWS,
        },
      });

      return new Response(streamPages(firstPage, readPageAfter, input.format), {
        headers: {
          "content-type": CONTENT_TYPE_BY_FORMAT[input.format],
          "content-disposition": `attachment; filename="audit-log.${input.format}"`,
        },
      });
    },
  });

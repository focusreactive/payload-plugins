import type { CollectionSlug } from "../../../../types/wire/primitives.js";
import type { ViewDocument, ViewDocuments } from "../../../../types/wire/ViewDocuments.js";
import type {
  CollectionDocumentsRepository,
  MatchingRequest,
  TitlesById,
  TitlesRequest,
} from "../model/CollectionDocumentsRepository.interface.js";

type Held = Readonly<Record<CollectionSlug, readonly ViewDocument[]>>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const idsOf = (where: unknown): ReadonlySet<string> | null => {
  if (!isRecord(where)) return null;
  const clauses = Array.isArray(where.and) ? where.and : [where];
  const sets = clauses.flatMap((clause) => {
    const id: unknown = isRecord(clause) ? clause.id : undefined;
    const among: unknown = isRecord(id) ? id.in : undefined;
    return Array.isArray(among) ? [new Set(among.map(String))] : [];
  });
  if (sets.length === 0) return null;
  return new Set([...(sets[0] ?? [])].filter((id) => sets.every((set) => set.has(id))));
};

/**
 * Filters only by `id.in` in `where` and by `search` on the title; other `where` clauses, `sort` and `page` are ignored.
 */
export class InMemoryCollectionDocumentsRepository implements CollectionDocumentsRepository {
  readonly requests: MatchingRequest[] = [];

  private readonly documents: Held;
  private readonly limit: number;
  private gate: Promise<void> | null = null;
  private failure: Error | null = null;

  constructor(documents: Held, limit: number) {
    this.documents = documents;
    this.limit = limit;
  }

  holdNextMatching(): () => void {
    let open: (() => void) | undefined;
    this.gate = new Promise((resolve) => {
      open = resolve;
    });
    return () => open?.();
  }

  failNextMatching(error: Error): void {
    this.failure = error;
  }

  async matching(request: MatchingRequest): Promise<ViewDocuments> {
    this.requests.push(request);
    const { signal } = request;
    signal?.throwIfAborted();
    const waiting = this.gate;
    this.gate = null;
    if (waiting) {
      await Promise.race([
        waiting,
        new Promise<never>((_resolve, reject) => {
          signal?.addEventListener("abort", () => reject(signal.reason));
        }),
      ]);
    }
    if (this.failure) {
      const failure = this.failure;
      this.failure = null;
      throw failure;
    }
    const { query } = request;
    const among = idsOf(query.where);
    const search = query.search?.toLowerCase() ?? "";
    const found = (this.documents[request.collection] ?? []).filter(
      ({ id, title }) =>
        (among === null || among.has(id)) &&
        (search === "" || (title ?? "").toLowerCase().includes(search))
    );
    return { total: found.length, docs: found.length > this.limit ? null : [...found] };
  }

  async titles({ collection, ids }: TitlesRequest): Promise<TitlesById> {
    const documents = this.documents[collection] ?? [];
    return new Map(
      documents.filter(({ id }) => ids.includes(id)).map(({ id, title }) => [id, title])
    );
  }
}

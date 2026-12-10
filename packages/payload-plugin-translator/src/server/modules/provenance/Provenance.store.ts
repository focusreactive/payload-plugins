import type { CollectionSlug, Payload, Where } from "payload";

import type { StoredDocumentKey } from "../../../core/domain/document-address/index.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";
import { freshReq } from "../../shared/payload/RequestScope.shapes.js";
import type {
  ProvenanceKey,
  ProvenanceStore,
  RecordedFingerprints,
  ProvenanceReceipt,
} from "../../../core/domain/provenance/index.js";
import {
  parseSourceFingerprint,
  serializeSourceFingerprint,
} from "../../../core/domain/provenance/index.js";

export type ProvenanceStoreFactory = (payload: Payload, scope?: RequestScope) => ProvenanceStore;

interface ProvenanceDoc extends Record<string, unknown> {
  id: string | number;
}

function documentWhere(document: StoredDocumentKey): Where {
  return {
    and: [{ collectionSlug: { equals: document.slug } }, { documentId: { equals: document.id } }],
  };
}

function documentsWhere(collectionSlug: string, documentIds: readonly string[]): Where {
  return {
    and: [{ collectionSlug: { equals: collectionSlug } }, { documentId: { in: [...documentIds] } }],
  };
}

type StoredKeyColumns = Pick<ProvenanceReceipt, "collectionSlug" | "documentId" | "targetLocale">;

const columnsOf = ({ document, targetLocale }: ProvenanceKey): StoredKeyColumns => {
  return { collectionSlug: document.slug, documentId: document.id, targetLocale };
};

function keyWhere(columns: StoredKeyColumns): Where {
  return {
    and: [
      { collectionSlug: { equals: columns.collectionSlug } },
      { documentId: { equals: columns.documentId } },
      { targetLocale: { equals: columns.targetLocale } },
    ],
  };
}

const readFingerprint = (stored: unknown): RecordedFingerprints | null =>
  parseSourceFingerprint(stored == null ? null : String(stored));

function toRecord(doc: ProvenanceDoc): ProvenanceReceipt {
  return {
    collectionSlug: String(doc.collectionSlug),
    documentId: String(doc.documentId),
    targetLocale: String(doc.targetLocale),
    sourceLocale: String(doc.sourceLocale),
    sourceFingerprint: readFingerprint(doc.sourceFingerprint),
    translatedAt: new Date(doc.translatedAt as string | number | Date).toISOString(),
  };
}

function toStoredData(record: ProvenanceReceipt): Record<string, unknown> {
  return {
    ...record,
    sourceFingerprint:
      record.sourceFingerprint === null
        ? null
        : serializeSourceFingerprint(record.sourceFingerprint),
  };
}

/**
 * Payload-backed {@link ProvenanceStore}. All Payload coupling for provenance lives here; the core
 * knows only the port. Records are keyed by `(collectionSlug, documentId, targetLocale)`; `upsert`
 * matches on that key so a re-translation updates the row in place instead of duplicating it.
 *
 * The sidecar holds custom fields that no generated collection type describes, so the slug is cast to
 * `CollectionSlug` once; the record shape is guaranteed by {@link makeProvenanceCollection}.
 */
export class PayloadProvenanceStore implements ProvenanceStore {
  private readonly payload: Payload;
  private readonly collection: CollectionSlug;
  private readonly scope: RequestScope;

  constructor(payload: Payload, slug: string, scope: RequestScope = {}) {
    this.payload = payload;
    this.collection = slug as CollectionSlug;
    this.scope = scope;
  }

  private req(): { transactionID?: string | number } {
    return freshReq(this.scope);
  }

  async upsert(record: ProvenanceReceipt): Promise<void> {
    const data = toStoredData(record);
    const existing = await this.findDoc(record);
    if (existing === null) {
      try {
        // security-allow local-api: the plugin's own provenance collection, which its access rules close to every caller, holding bookkeeping rather than host content
        await this.payload.create({ req: this.req(), collection: this.collection, data });
      } catch (error) {
        const raceWinner = await this.findDoc(record);
        if (raceWinner === null) throw error;
        // security-allow local-api: the plugin's own provenance collection, which its access rules close to every caller, holding bookkeeping rather than host content
        await this.payload.update({
          req: this.req(),
          collection: this.collection,
          id: raceWinner.id,
          data,
        });
      }
    } else {
      // security-allow local-api: the plugin's own provenance collection, which its access rules close to every caller, holding bookkeeping rather than host content
      await this.payload.update({
        req: this.req(),
        collection: this.collection,
        id: existing.id,
        data,
      });
    }
  }

  async find(key: ProvenanceKey): Promise<ProvenanceReceipt | null> {
    const doc = await this.findDoc(columnsOf(key));
    return doc === null ? null : toRecord(doc);
  }

  async findByDocument(document: StoredDocumentKey): Promise<ProvenanceReceipt[]> {
    // security-allow local-api: the plugin's own provenance collection, which its access rules close to every caller, holding bookkeeping rather than host content
    const result = await this.payload.find({
      req: this.req(),
      collection: this.collection,
      where: documentWhere(document),
      depth: 0,
      pagination: false,
    });
    return (result.docs as ProvenanceDoc[]).map(toRecord);
  }

  async findByDocuments(
    collectionSlug: string,
    documentIds: readonly string[]
  ): Promise<ProvenanceReceipt[]> {
    if (documentIds.length === 0) return [];
    // security-allow local-api: the plugin's own provenance collection, which its access rules close to every caller, holding bookkeeping rather than host content
    const result = await this.payload.find({
      req: this.req(),
      collection: this.collection,
      where: documentsWhere(collectionSlug, documentIds),
      depth: 0,
      pagination: false,
    });
    return (result.docs as ProvenanceDoc[]).map(toRecord);
  }

  async rebaseSource(
    key: ProvenanceKey,
    source: { sourceLocale: string; sourceFingerprint: RecordedFingerprints }
  ): Promise<void> {
    const existing = await this.findDoc(columnsOf(key));
    if (existing === null) return;
    // security-allow local-api: the plugin's own provenance collection, which its access rules close to every caller, holding bookkeeping rather than host content
    await this.payload.update({
      req: this.req(),
      collection: this.collection,
      id: existing.id,
      data: {
        sourceLocale: source.sourceLocale,
        sourceFingerprint: serializeSourceFingerprint(source.sourceFingerprint),
      },
    });
  }

  /**
   * Deliberately outside the caller's transaction, unlike every other write here: a failed sidecar
   * delete must never roll back the document delete that triggered it.
   */
  async deleteByDocument(document: StoredDocumentKey): Promise<void> {
    // security-allow local-api: the plugin's own provenance collection, which its access rules close to every caller, holding bookkeeping rather than host content
    await this.payload.delete({
      collection: this.collection,
      where: documentWhere(document),
    });
  }

  private async findDoc(columns: StoredKeyColumns): Promise<ProvenanceDoc | null> {
    // security-allow local-api: the plugin's own provenance collection, which its access rules close to every caller, holding bookkeeping rather than host content
    const result = await this.payload.find({
      req: this.req(),
      collection: this.collection,
      where: keyWhere(columns),
      limit: 1,
      depth: 0,
      pagination: false,
    });
    return (result.docs[0] as ProvenanceDoc | undefined) ?? null;
  }
}

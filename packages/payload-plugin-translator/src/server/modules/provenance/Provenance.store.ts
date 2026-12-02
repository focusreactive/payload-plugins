import { project, system } from "@focus-reactive/payload-plugin-guard";
import type { CollectionSlug, Payload, Where } from "payload";

import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";
import { localRequest } from "../../shared/payload/acting.js";
import type {
  ProvenanceKey,
  ProvenanceStore,
  SourceFingerprint,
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

function documentWhere(collectionSlug: string, documentId: string): Where {
  return {
    and: [{ collectionSlug: { equals: collectionSlug } }, { documentId: { equals: documentId } }],
  };
}

function keyWhere(key: ProvenanceKey): Where {
  return {
    and: [
      { collectionSlug: { equals: key.collectionSlug } },
      { documentId: { equals: key.documentId } },
      { targetLocale: { equals: key.targetLocale } },
    ],
  };
}

const readFingerprint = (stored: unknown): SourceFingerprint | null =>
  parseSourceFingerprint(stored == null ? null : String(stored));

/** The only place stored text becomes a {@link SourceFingerprint}. */
function toRecord(doc: ProvenanceDoc): ProvenanceReceipt {
  return {
    collectionSlug: String(doc.collectionSlug),
    documentId: String(doc.documentId),
    targetLocale: String(doc.targetLocale),
    sourceLocale: String(doc.sourceLocale),
    sourceFingerprint: readFingerprint(doc.sourceFingerprint),
    translatedAt: new Date(doc.translatedAt as string | number | Date).toISOString(),
    dismissedFingerprint: readFingerprint(doc.dismissedFingerprint),
  };
}

function toStoredData(record: ProvenanceReceipt): Record<string, unknown> {
  return {
    ...record,
    sourceFingerprint:
      record.sourceFingerprint === null
        ? null
        : serializeSourceFingerprint(record.sourceFingerprint),
    dismissedFingerprint:
      record.dismissedFingerprint === null
        ? null
        : serializeSourceFingerprint(record.dismissedFingerprint),
  };
}

const plain = <T>(result: { docs: unknown[] }): T[] =>
  project(result, (value) => value.docs) as unknown as T[];

/**
 * Payload-backed {@link ProvenanceStore}. All Payload coupling for provenance lives here; the core
 * knows only the port. Records are keyed by `(collectionSlug, documentId, targetLocale)`; `upsert`
 * matches on that key so a re-translation updates the row in place instead of duplicating it.
 *
 * The sidecar holds custom fields that no generated collection type describes, so the slug is cast to
 * `CollectionSlug` once; the record shape is guaranteed by {@link makeProvenanceCollection}.
 *
 * The sidecar is closed to every user by the project's policy; the plugin writes it only after the
 * caller's own rights on the translated document were checked, so every call here runs with access
 * off and only on the sidecar's own slug.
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

  private async store(reason: string, scope: RequestScope = this.scope) {
    return system(await localRequest(this.payload, { scope }), reason, [this.collection]);
  }

  async upsert(record: ProvenanceReceipt): Promise<void> {
    const data = toStoredData(record);
    const store = await this.store("record what a translation was made from");
    const existing = await this.findDoc(record);
    if (existing === null) {
      try {
        await store.create({ collection: this.collection, data });
      } catch (error) {
        const raceWinner = await this.findDoc(record);
        if (raceWinner === null) throw error;
        await store.update({ collection: this.collection, id: raceWinner.id, data });
      }
    } else {
      await store.update({ collection: this.collection, id: existing.id, data });
    }
  }

  async find(key: ProvenanceKey): Promise<ProvenanceReceipt | null> {
    const doc = await this.findDoc(key);
    return doc === null ? null : toRecord(doc);
  }

  async findByDocument(collectionSlug: string, documentId: string): Promise<ProvenanceReceipt[]> {
    return (await this.findDocs(documentWhere(collectionSlug, documentId))).map(toRecord);
  }

  async dismiss(key: ProvenanceKey, dismissedFingerprint: SourceFingerprint): Promise<void> {
    const existing = await this.findDoc(key);
    if (existing === null) return;
    const store = await this.store("acknowledge that a translation is behind its source");
    await store.update({
      collection: this.collection,
      id: existing.id,
      data: { dismissedFingerprint: serializeSourceFingerprint(dismissedFingerprint) },
    });
  }

  async deleteByDocument(collectionSlug: string, documentId: string): Promise<void> {
    const docs = await this.findDocs(documentWhere(collectionSlug, documentId), {});
    const store = await this.store("drop the translation records of a deleted document", {});
    for (const doc of docs) {
      await store.delete({ collection: this.collection, id: doc.id });
    }
  }

  private async findDocs(where: Where, scope: RequestScope = this.scope): Promise<ProvenanceDoc[]> {
    const store = await this.store("read what translations were made from", scope);
    const result = await store.find({
      collection: this.collection,
      where,
      depth: 0,
      pagination: false,
    });
    return plain<ProvenanceDoc>(result);
  }

  private async findDoc(key: ProvenanceKey): Promise<ProvenanceDoc | null> {
    const [doc] = await this.findDocs(keyWhere(key));
    return doc ?? null;
  }
}

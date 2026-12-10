import {
  type CollectionAddress,
  storedKeyOf,
} from "../../../core/domain/document-address/index.js";
import type { FieldFingerprints } from "../../../core/domain/content-projection/computeFieldFingerprints.js";
import type { SourceFingerprinter } from "../../../core/domain/content-projection/sourceFingerprinter.js";
import type { LeafAddress } from "../../../core/domain/content-projection/idPath.js";
import { isRecordStale } from "../../../core/domain/provenance/index.js";
import type { ProvenanceKey, ProvenanceStore } from "../../../core/domain/provenance/index.js";
import { driftedAddresses, keptFingerprint } from "../../../core/domain/provenance/index.js";
import type { LocaleCode } from "../../../types/wire/primitives.js";
import type { RequestScope } from "../../shared/payload/RequestScope.shapes.js";
import type { BestEffort } from "./bestEffortIn.js";
import { bestEffortIn } from "./bestEffortIn.js";
import type { ProvenanceLogger, SourceDocumentReader } from "./Provenance.shapes.js";

/** What one translated locale of a document is measured to be, as the domain says it. */
export type LocaleStaleness = {
  targetLocale: string;
  sourceLocale: string;
  isStale: boolean;
  translatedAt: string;
  /** Absent, not empty, when the receipt's fingerprint is empty or unreadable: nothing is known. */
  changedLeaves?: LeafAddress[];
};

export type DocumentStalenessIo = {
  logger: ProvenanceLogger;
  readSource: SourceDocumentReader;
  fingerprintOf: SourceFingerprinter;
};

/**
 * Whether a translated locale is out of date, and the act of saying it no longer is.
 */
export class DocumentStaleness {
  private readonly store: ProvenanceStore;
  private readonly readSource: SourceDocumentReader;
  private readonly fingerprintOf: SourceFingerprinter;
  private readonly bestEffort: BestEffort;

  constructor(store: ProvenanceStore, scope: RequestScope, io: DocumentStalenessIo) {
    this.store = store;
    this.readSource = io.readSource;
    this.fingerprintOf = io.fingerprintOf;
    this.bestEffort = bestEffortIn(scope, io.logger);
  }

  /**
   * Judges every receipt against `original`, whatever locale the receipt names; when `original`
   * cannot be read no locale reports — {@link bestEffortIn} says when a failure escapes instead.
   */
  async getStaleness(
    document: CollectionAddress,
    original: LocaleCode,
    user: Record<string, unknown> | null = null
  ): Promise<LocaleStaleness[]> {
    const records = await this.store.findByDocument(storedKeyOf(document));
    if (records.length === 0) return [];

    const originalNow = await this.bestEffort(
      { collection: document.collection, documentId: document.id, sourceLocale: original },
      "translator: failed to compute staleness for document",
      () => this.sourceAsItStands({ document, sourceLocale: original, user })
    );
    if (originalNow == null) return [];

    return records.map((record) => {
      const recorded = record.sourceFingerprint;
      return {
        targetLocale: record.targetLocale,
        sourceLocale: record.sourceLocale,
        isStale: isRecordStale(record, originalNow),
        translatedAt: record.translatedAt,
        ...(recorded === null ? {} : { changedLeaves: driftedAddresses(recorded, originalNow) }),
      };
    });
  }

  /**
   * Unlike the reads, not best-effort: a store failure reaches the person who pressed keep.
   */
  async dismiss(
    document: CollectionAddress,
    targetLocale: string,
    original: LocaleCode,
    user: Record<string, unknown> | null = null
  ): Promise<"kept" | "source-unavailable"> {
    const key: ProvenanceKey = { document: storedKeyOf(document), targetLocale };
    const record = await this.store.find(key);
    if (!record) return "kept";

    const sourceNow = await this.sourceAsItStands({ document, sourceLocale: original, user });
    if (sourceNow === null) return "source-unavailable";

    await this.store.rebaseSource(key, {
      sourceLocale: original,
      sourceFingerprint: keptFingerprint(record.sourceFingerprint, sourceNow),
    });
    return "kept";
  }

  private async sourceAsItStands(where: {
    document: CollectionAddress;
    sourceLocale: string;
    user: Record<string, unknown> | null;
  }): Promise<FieldFingerprints | null> {
    const sourceData = await this.readSource({
      collection: where.document.collection,
      id: where.document.id,
      locale: where.sourceLocale,
      user: where.user,
    });
    if (!sourceData) return null;

    return this.fingerprintOf(where.document, sourceData);
  }
}

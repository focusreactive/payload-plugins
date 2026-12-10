import type {
  ProvenanceReceipt,
  ProvenanceStore,
} from "../../../../../core/domain/provenance/index.js";

const same = (receipt: ProvenanceReceipt, slug: string, id: string, locale: string) => {
  return (
    receipt.collectionSlug === slug && receipt.documentId === id && receipt.targetLocale === locale
  );
};

export const inMemoryProvenanceStore = (): ProvenanceStore & { receipts: ProvenanceReceipt[] } => {
  const receipts: ProvenanceReceipt[] = [];

  return {
    receipts,
    async upsert(receipt) {
      const at = receipts.findIndex((one) =>
        same(one, receipt.collectionSlug, receipt.documentId, receipt.targetLocale)
      );
      if (at === -1) receipts.push(receipt);
      else receipts[at] = receipt;
    },
    async find({ document, targetLocale }) {
      return receipts.find((one) => same(one, document.slug, document.id, targetLocale)) ?? null;
    },
    async findByDocument(document) {
      return receipts.filter(
        (one) => one.collectionSlug === document.slug && one.documentId === document.id
      );
    },
    async rebaseSource({ document, targetLocale }, source) {
      const found = receipts.find((one) => same(one, document.slug, document.id, targetLocale));
      if (found) Object.assign(found, source);
    },
    async deleteByDocument(document) {
      for (let at = receipts.length - 1; at >= 0; at--) {
        const one = receipts[at];
        if (one && one.collectionSlug === document.slug && one.documentId === document.id) {
          receipts.splice(at, 1);
        }
      }
    },
  };
};

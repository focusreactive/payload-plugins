import { documentKeyText, type DocumentAddress } from "../document-address/index.js";

type OnADocument = { document: DocumentAddress };

type Admission<Work> = {
  admitted: Work[];
  busyDocuments: DocumentAddress[];
};

/**
 * One run per document at a time: Payload rebuilds the whole document from the state a run read, so
 * a later write puts the earlier run's locales back as they were. Any unsettled run blocks, however
 * few locales it covers.
 */
export function admitWork<Work extends OnADocument>(args: {
  work: readonly Work[];
  inFlight: readonly OnADocument[];
}): Admission<Work> {
  const busyKeys = new Set(args.inFlight.map((item) => documentKeyText(item.document)));
  const admitted: Work[] = [];
  const busy = new Map<string, DocumentAddress>();

  for (const item of args.work) {
    const key = documentKeyText(item.document);
    if (busyKeys.has(key)) busy.set(key, item.document);
    else admitted.push(item);
  }

  return { admitted, busyDocuments: [...busy.values()] };
}

import { useQueries } from "@tanstack/react-query";

import type { DocumentId, LocaleCode } from "../../../../types/wire/primitives.js";
import { ID_AS_TITLE } from "../../../../types/wire/ViewDocuments.js";
import { chunksOf } from "../../../shared/utils/chunksOf.js";
import { useCollectionDocumentsRepository } from "../api/CollectionDocumentsContext.js";
import type { TitlesById } from "../model/CollectionDocumentsRepository.interface.js";
import { titlesKey } from "./collectionDocumentsKeys.js";

const IDS_PER_PAYLOAD_REST_READ = 100;

type TitlesRead = {
  collection: string;
  ids: readonly DocumentId[];
  locale: LocaleCode;
  titleField: string | undefined;
};

export function useDocumentTitles({ collection, ids, locale, titleField }: TitlesRead): TitlesById {
  const repository = useCollectionDocumentsRepository();
  const field = titleField === undefined || titleField === ID_AS_TITLE ? null : titleField;
  const reads = useQueries({
    queries:
      field === null
        ? []
        : chunksOf(ids, IDS_PER_PAYLOAD_REST_READ).map((chunk) => ({
            queryKey: titlesKey(collection, locale, field, chunk.join(",")),
            queryFn: () => repository.titles({ collection, ids: chunk, locale, titleField: field }),
          })),
  });
  return new Map(reads.flatMap(({ data }) => [...(data ?? [])]));
}

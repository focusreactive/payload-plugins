import { ENDPOINTS } from "../../../../types/wire/endpoints.js";
import type { ViewDocuments } from "../../../../types/wire/ViewDocuments.js";
import type { ApiRequest } from "../../../shared/api/createRequest.js";
import { idOf } from "../../../shared/utils/idOf.js";
import { titleOf } from "../../../shared/utils/titleOf.js";
import type {
  CollectionDocumentsRepository,
  MatchingRequest,
  TitlesById,
  TitlesRequest,
} from "../model/CollectionDocumentsRepository.interface.js";
import { foundDocumentsAnswer, viewDocumentsAnswer } from "./answers.js";

type Requests = { plugin: ApiRequest; payloadRest: ApiRequest };

export class HttpCollectionDocumentsRepository implements CollectionDocumentsRepository {
  private readonly requests: Requests;

  constructor(requests: Requests) {
    this.requests = requests;
  }

  async matching({ collection, query, signal }: MatchingRequest): Promise<ViewDocuments> {
    const { method, path } = ENDPOINTS.viewDocuments;
    const answer = await this.requests.plugin(
      path.replace(":collection_slug", encodeURIComponent(collection)),
      { method, body: query, signal }
    );
    return viewDocumentsAnswer.parse(answer).data;
  }

  async titles({ collection, ids, locale, titleField }: TitlesRequest): Promise<TitlesById> {
    if (ids.length === 0) return new Map();
    const answer = await this.requests.payloadRest(`/${encodeURIComponent(collection)}`, {
      query: {
        where: JSON.stringify({ id: { in: ids } }),
        depth: 0,
        pagination: false,
        draft: true,
        "fallback-locale": "none",
        locale,
        [`select[${titleField}]`]: true,
      },
    });
    const { docs } = foundDocumentsAnswer.parse(answer);
    return new Map(
      docs.flatMap((doc) => {
        const id = idOf(doc.id);
        return id === null ? [] : [[id, titleOf(doc, titleField)] as const];
      })
    );
  }
}

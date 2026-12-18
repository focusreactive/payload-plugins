import { describeCollectionDocumentsContract } from "./CollectionDocumentsRepository.contract";
import { InMemoryCollectionDocumentsRepository } from "./InMemoryCollectionDocumentsRepository.fixture";

describeCollectionDocumentsContract("in-memory", (held, limit) => ({
  repository: new InMemoryCollectionDocumentsRepository(held, limit),
}));

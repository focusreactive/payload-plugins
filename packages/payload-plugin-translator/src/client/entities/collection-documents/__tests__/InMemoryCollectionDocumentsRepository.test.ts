import { describeCollectionDocumentsContract } from "./CollectionDocumentsRepository.contract.js";
import { InMemoryCollectionDocumentsRepository } from "./InMemoryCollectionDocumentsRepository.fixture.js";

describeCollectionDocumentsContract("in-memory", (held, limit) => ({
  repository: new InMemoryCollectionDocumentsRepository(held, limit),
}));

import { InMemoryTranslationRepository } from "./InMemoryTranslationRepository.fixture";
import { describeTranslationRepositoryContract } from "./TranslationRepository.contract";

const LOCALES = { source: "en", targets: ["de", "fr"] };

describeTranslationRepositoryContract("in-memory", () => {
  const repository = new InMemoryTranslationRepository(
    [
      { kind: "collection", collection: "pages", id: "1" },
      { kind: "collection", collection: "pages", id: "2" },
      { kind: "global", global: "pages" },
    ],
    LOCALES
  );
  return {
    repository,
    locales: LOCALES,
    failRunInFlight: (collection, id) => {
      repository.world.settle({ collection, id }, "failed");
    },
  };
});

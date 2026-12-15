import { describeBulkSelectionContract } from "./BulkSelectionRepository.contract";
import { InMemoryBulkSelectionRepository } from "./InMemoryBulkSelectionRepository.fixture";

describeBulkSelectionContract("in-memory", () => {
  const store = new Map();
  return { forUser: (userId) => new InMemoryBulkSelectionRepository(userId, store) };
});

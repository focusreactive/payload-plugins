import { describeBulkSelectionContract } from "./BulkSelectionRepository.contract.js";
import { InMemoryBulkSelectionRepository } from "./InMemoryBulkSelectionRepository.fixture.js";

describeBulkSelectionContract("in-memory", () => {
  const store = new Map();
  return { forUser: (userId) => new InMemoryBulkSelectionRepository(userId, store) };
});

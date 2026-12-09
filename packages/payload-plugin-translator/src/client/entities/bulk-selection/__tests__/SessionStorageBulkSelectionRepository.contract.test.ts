// @vitest-environment jsdom
import { beforeEach } from "vitest";

import { SessionStorageBulkSelectionRepository } from "../api/SessionStorageBulkSelectionRepository.js";
import { describeBulkSelectionContract } from "./BulkSelectionRepository.contract.js";

beforeEach(() => {
  sessionStorage.clear();
});

describeBulkSelectionContract("sessionStorage", () => ({
  forUser: (userId) => new SessionStorageBulkSelectionRepository(userId),
}));

// @vitest-environment jsdom
import { beforeEach } from "vitest";

import { SessionStorageBulkSelectionRepository } from "../api/SessionStorageBulkSelectionRepository";
import { describeBulkSelectionContract } from "./BulkSelectionRepository.contract";

beforeEach(() => {
  sessionStorage.clear();
});

describeBulkSelectionContract("sessionStorage", () => ({
  forUser: (userId) => new SessionStorageBulkSelectionRepository(userId),
}));

// @vitest-environment jsdom
import { cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { SeededRun } from "../../../../entities/translation/__tests__/stub-world/model/index.js";
import { ApiRequestError } from "../../../../shared/api/errors/ApiRequestError.js";
import { barOf, openPanel, seeded, show } from "./panel.fixture.js";

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: 0 }) }));

afterEach(cleanup);

const LOST_JOB = "This run has lost its job — cancel it, then start the translation again.";
const NOT_RETRYABLE = "This run can no longer be retried — start the translation again.";

const QUEUED: SeededRun = { status: "queued", locales: ["de"] };
const FAILED: SeededRun = { status: "failed", locales: ["fr", "es"] };

async function press(run: SeededRun, name: RegExp | string, answer: () => Promise<void>) {
  const { repository } = show({ rules: seeded(run) });
  const runNow = vi.spyOn(repository, "runNow").mockImplementation(answer);
  const dialog = await openPanel();
  const button = await barOf(dialog).findByRole("button", { name });
  fireEvent.click(button);
  await waitFor(() => expect(runNow).toHaveBeenCalledTimes(1));
  return dialog;
}

describe("the bar's answers to Run now and Retry", () => {
  it("shows no line when the scheduler took the run first (the server answers with no content)", async () => {
    const dialog = await press(QUEUED, "Run Deutsch now", () => Promise.resolve());

    await waitFor(() => expect(barOf(dialog).queryByRole("alert")).toBeNull());
    expect(within(dialog).queryByText(/No run found/u)).toBeNull();
  });

  it("names what to do when a queued run has lost its job", async () => {
    const dialog = await press(QUEUED, "Run Deutsch now", () =>
      Promise.reject(new ApiRequestError("rejected", LOST_JOB, { status: 409 }))
    );

    expect((await barOf(dialog).findByRole("alert")).textContent).toBe(LOST_JOB);
  });

  it("says a failed run can no longer be retried when the server says so", async () => {
    const dialog = await press(FAILED, /^Retry/u, () =>
      Promise.reject(new ApiRequestError("rejected", NOT_RETRYABLE, { status: 409 }))
    );

    await waitFor(() => expect(barOf(dialog).getAllByRole("alert")).toHaveLength(2));
    expect(barOf(dialog).getAllByRole("alert")[0]?.textContent).toBe(NOT_RETRYABLE);
  });

  it("says so when the document has no run at all", async () => {
    const dialog = await press(QUEUED, "Run Deutsch now", () =>
      Promise.reject(new ApiRequestError("not-found", "No run found for this document"))
    );

    expect((await barOf(dialog).findByRole("alert")).textContent).toBe(
      "No run found for this document"
    );
  });
});

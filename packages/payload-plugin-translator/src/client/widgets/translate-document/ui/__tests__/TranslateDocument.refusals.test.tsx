// @vitest-environment jsdom
import { cleanup, fireEvent, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  type Actor,
  OWNER,
} from "../../../../entities/translation/__tests__/stub-world/model/StubWorld.js";
import { ApiRequestError } from "../../../../shared/api/errors/ApiRequestError.js";
import { barOf, openPanel, seeded, show } from "./panel.fixture.js";

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: 0 }) }));

afterEach(cleanup);

const RUN_REFUSED =
  "The server did not run this translation: your rights or this document's runs changed since the panel last loaded.";
const FORBIDDEN = new ApiRequestError("forbidden", "Forbidden", { status: 403 });

const queuedBy = (requester: string, actor: Actor = OWNER) => {
  return {
    ...seeded({ status: "queued", locales: ["de"], requester }),
    holdsRuns: true,
    actor,
  };
};

const watchedForStaleControls = (dialog: HTMLElement) => {
  const frames: string[] = [];
  const bar = () => dialog.querySelector('section[aria-label="Translation run"]');
  const record = () => {
    const html = bar()?.innerHTML ?? "";
    const showsRefusal = bar()?.querySelector('[role="alert"]')?.textContent === RUN_REFUSED;
    if (showsRefusal && /Run Deutsch now/u.test(html)) frames.push(html);
  };
  const observer = new MutationObserver(record);
  observer.observe(dialog, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
  });
  return { frames, stop: () => observer.disconnect() };
};

describe("Run now refused after the panel was read", () => {
  it("says so and, in the first frame that says so, draws no Run now (the user's own right to manage jobs was withdrawn)", async () => {
    const { repository } = show({
      rules: queuedBy("someone-else", { ...OWNER, manageJobs: true }),
    });
    vi.spyOn(repository, "runNow").mockImplementation(async () => {
      repository.world.actAs({ ...OWNER, manageJobs: false });
      throw FORBIDDEN;
    });
    const dialog = await openPanel();
    const bar = barOf(dialog);
    const runNow = await bar.findByRole("button", { name: "Run Deutsch now" });
    const watch = watchedForStaleControls(dialog);

    fireEvent.click(runNow);

    await waitFor(() => expect(bar.getByRole("alert").textContent).toBe(RUN_REFUSED));
    watch.stop();
    expect(watch.frames).toStrictEqual([]);
    expect(bar.queryByRole("button", { name: /Run Deutsch now|Cancel/u })).toBeNull();
    expect(bar.getByRole("status")).not.toBeNull();
  });

  it("keeps the refusal, alone, when the right to translate was withdrawn and the read now refuses", async () => {
    const { repository } = show({ rules: queuedBy("owner") });
    vi.spyOn(repository, "runNow").mockImplementation(async () => {
      vi.spyOn(repository, "getDocumentState").mockRejectedValue(FORBIDDEN);
      throw FORBIDDEN;
    });
    const dialog = await openPanel();
    const bar = barOf(dialog);
    fireEvent.click(await bar.findByRole("button", { name: "Run Deutsch now" }));

    await waitFor(() => expect(bar.getByRole("alert").textContent).toBe(RUN_REFUSED));
    expect(bar.queryByRole("status")).toBeNull();
    expect(bar.queryAllByRole("button")).toHaveLength(0);
  });
});

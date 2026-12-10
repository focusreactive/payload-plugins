// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture.js";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index.js";
import {
  type BarState,
  type DocumentAddress,
  TranslationRepositoryProvider,
} from "../../../../entities/translation/index.js";
import { ApiRequestError } from "../../../../shared/api/errors/ApiRequestError.js";
import { useRunCommands } from "../useRunCommands.js";
import { AT } from "./runBar.fixture.js";

afterEach(cleanup);

const LATER = "2026-11-01T10:00:00.000Z";
const DOCUMENT: DocumentAddress = { kind: "collection", collection: "pages", id: "1" };
const OTHER_DOCUMENT: DocumentAddress = { kind: "collection", collection: "pages", id: "2" };

const RUN_REFUSED =
  "The server did not run this translation: your rights or this document's runs changed since the panel last loaded.";
const CANCEL_REFUSED =
  "The server did not cancel this run: your rights or this document's runs changed since the panel last loaded.";
const NOT_UPDATABLE = "You may not change this document, so nothing was queued.";
const NOTHING_QUEUED = "The server queued nothing for this document.";

const live = (queuedAt: string, kind: "queued" | "translating" = "queued"): BarState => {
  const run = { locales: ["de"], undelivered: ["de"], queuedAt, may: { run: true, cancel: true } };
  if (kind === "queued") return { kind, ...run };
  return { kind, ...run, current: "de", position: 1 };
};
const failed = (queuedAt: string): BarState => {
  return {
    kind: "failed",
    failedLocale: "de",
    message: "no",
    retry: ["de"],
    queuedAt,
    may: { run: true, cancel: true },
    idle: { kind: "nothing-ticked" },
  };
};
const IDLE: BarState = { kind: "nothing-ticked" };
const UNREAD: BarState = { kind: "unread" };

const harness = () => {
  const repository = new InMemoryTranslationRepository(
    [DOCUMENT, OTHER_DOCUMENT],
    { source: "en", targets: ["de"] },
    SCENARIOS.empty
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <TranslationRepositoryProvider repository={repository}>
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    </TranslationRepositoryProvider>
  );
  const view = renderHook(
    ({ bar, document }: { bar: BarState; document: typeof DOCUMENT }) =>
      useRunCommands(document, () => undefined, bar, { dataUpdatedAt: 0, errorUpdatedAt: 0 }),
    { wrapper, initialProps: { bar: live(AT), document: DOCUMENT } }
  );
  const shown = () => view.result.current.error?.message ?? null;
  const press = async (command: () => void) => {
    act(command);
    await waitFor(() => expect(view.result.current.pending).toBeNull());
  };
  return { repository, view, shown, press };
};

describe("a refused command is said in words", () => {
  it("words a cancel the server answered with a refusal", async () => {
    const { repository, view, shown, press } = harness();
    vi.spyOn(repository, "cancel").mockResolvedValue({ refused: ["1"] });

    await press(() => view.result.current.cancel());

    expect(shown()).toBe(CANCEL_REFUSED);
  });

  it("words a cancel answered 403 the same way", async () => {
    const { repository, view, shown, press } = harness();
    vi.spyOn(repository, "cancel").mockRejectedValue(
      new ApiRequestError("forbidden", "Forbidden", { status: 403 })
    );

    await press(() => view.result.current.cancel());

    expect(shown()).toBe(CANCEL_REFUSED);
  });

  it.each([
    [
      "Run now",
      (current: ReturnType<typeof harness>["view"]["result"]["current"]) => current.runNow(),
    ],
    [
      "Retry",
      (current: ReturnType<typeof harness>["view"]["result"]["current"]) => current.retry(),
    ],
  ])("words %s answered 403, whatever the cause", async (_name, command) => {
    const { repository, view, shown, press } = harness();
    vi.spyOn(repository, "runNow").mockRejectedValue(
      new ApiRequestError("forbidden", "Forbidden", { status: 403 })
    );

    await press(() => command(view.result.current));

    expect(shown()).toBe(RUN_REFUSED);
    expect(shown()).not.toMatch(/requester|queued by|another user/iu);
  });

  it.each([
    ["a 401", new ApiRequestError("forbidden", "Unauthorized", { status: 401 }), "Unauthorized"],
    [
      "a network error",
      new ApiRequestError("network", "offline"),
      "No answer from the server — showing what it now reports",
    ],
    [
      "a timeout",
      new ApiRequestError("timeout", "slow"),
      "No answer from the server — showing what it now reports",
    ],
  ])("keeps the text of %s on Run now", async (_name, failure, text) => {
    const { repository, view, shown, press } = harness();
    vi.spyOn(repository, "runNow").mockRejectedValue(failure);

    await press(() => view.result.current.runNow());

    expect(shown()).toBe(text);
  });

  it("says the document may not be changed when an enqueue was refused", async () => {
    const { repository, view, shown, press } = harness();
    vi.spyOn(repository, "enqueueDocument").mockResolvedValue({
      success: true,
      queued: 0,
      refused: ["1"],
    });

    await press(() => view.result.current.rebuild(["de"]));

    expect(shown()).toBe(NOT_UPDATABLE);
  });

  it("keeps the old text for an enqueue that queued nothing with nothing refused", async () => {
    const { repository, view, shown, press } = harness();
    vi.spyOn(repository, "enqueueDocument").mockResolvedValue({ success: true, queued: 0 });

    await press(() => view.result.current.rebuild(["de"]));

    expect(shown()).toBe(NOTHING_QUEUED);
  });
});

describe("a refusal lasts as long as the run it was raised on", () => {
  const refused = async (setup: ReturnType<typeof harness>) => {
    vi.spyOn(setup.repository, "cancel").mockResolvedValue({ refused: ["1"] });
    await setup.press(() => setup.view.result.current.cancel());
    expect(setup.shown()).toBe(CANCEL_REFUSED);
  };

  it.each<[string, BarState, BarState, BarState]>([
    [
      "live to failed to live (a retry by another user keeps queuedAt)",
      live(AT),
      failed(AT),
      live(AT),
    ],
    ["failed to live to failed", failed(AT), live(AT), failed(AT)],
    ["idle to live to idle", IDLE, live(AT), IDLE],
    ["unread to idle to unread", UNREAD, IDLE, UNREAD],
  ])("is cleared, not hidden, when the key changes: %s", async (_name, first, second, third) => {
    const setup = harness();
    setup.view.rerender({ bar: first, document: DOCUMENT });
    await refused(setup);

    setup.view.rerender({ bar: second, document: DOCUMENT });
    expect(setup.shown()).toBeNull();
    setup.view.rerender({ bar: third, document: DOCUMENT });
    expect(setup.shown()).toBeNull();
  });

  it.each<[string, BarState, BarState]>([
    ["live", live(AT), live(AT)],
    ["failed", failed(AT), failed(AT)],
    ["idle", IDLE, { kind: "up-to-date" }],
    ["unread", UNREAD, UNREAD],
    ["queued to translating", live(AT), live(AT, "translating")],
  ])("shows while the key stays: %s", async (_name, first, second) => {
    const setup = harness();
    setup.view.rerender({ bar: first, document: DOCUMENT });
    await refused(setup);

    setup.view.rerender({ bar: second, document: DOCUMENT });

    expect(setup.shown()).toBe(CANCEL_REFUSED);
  });

  it("does not follow a failed run replaced by another failed run", async () => {
    const setup = harness();
    setup.view.rerender({ bar: failed(AT), document: DOCUMENT });
    await refused(setup);

    setup.view.rerender({ bar: failed(LATER), document: DOCUMENT });

    expect(setup.shown()).toBeNull();
  });

  it("does not follow a busy answer into the idle bar", async () => {
    const setup = harness();
    vi.spyOn(setup.repository, "enqueueDocument").mockRejectedValue(
      new ApiRequestError("busy", "Already translating")
    );
    await setup.press(() => setup.view.result.current.rebuild(["de"]));
    expect(setup.shown()).toBe("Another translation of this document started first");

    setup.view.rerender({ bar: IDLE, document: DOCUMENT });

    expect(setup.shown()).toBeNull();
  });

  it("is cleared by the next command", async () => {
    const setup = harness();
    await refused(setup);
    vi.spyOn(setup.repository, "runNow").mockResolvedValue();

    await setup.press(() => setup.view.result.current.runNow());

    expect(setup.shown()).toBeNull();
  });

  it("does not show on another document after a soft navigation", async () => {
    const setup = harness();
    await refused(setup);

    setup.view.rerender({ bar: live(AT), document: OTHER_DOCUMENT });

    expect(setup.shown()).toBeNull();
  });
});

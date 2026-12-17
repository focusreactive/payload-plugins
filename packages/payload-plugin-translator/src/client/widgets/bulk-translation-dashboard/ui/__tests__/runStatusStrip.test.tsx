// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { translationKeys } from "../../../../entities/translation/index";
import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture";
import { ApiRequestError } from "../../../../shared/api/errors/ApiRequestError";
import {
  CHOICES,
  EVERY_ABILITY,
  LABELS,
  QUEUED,
  type BulkWorld,
  entriesOf,
  renderBulkWorld,
} from "./bulkWorld.fixture";

const PAYLOAD = vi.hoisted(() => ({
  selected: [] as (string | number)[],
  query: { search: "", where: { _status: { equals: "published" } } },
  toast: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
}));

vi.mock("@payloadcms/ui", async () => ({
  Tooltip: (await import("./payloadTooltip.mock")).Tooltip,
  useListQuery: () => ({
    collectionSlug: "pages",
    data: {
      docs: [
        { id: 1, title: "Summer festival" },
        { id: 2, title: "Pricing" },
        { id: 3, title: "Contact" },
      ],
    },
    query: PAYLOAD.query,
    isGroupingBy: false,
  }),
  useListDrawerContext: () => ({}),
  useConfig: () => ({
    config: { routes: { api: "/api" } },
    getEntityConfig: () => ({ slug: "pages", admin: { useAsTitle: "title" } }),
  }),
  useSelection: () => ({
    count: PAYLOAD.selected.length,
    selectedIDs: PAYLOAD.selected,
    selectAll: "none",
    totalDocs: 3,
  }),
  useLocale: () => ({ code: "en" }),
  toast: PAYLOAD.toast,
}));
vi.mock("@payloadcms/ui/providers/Selection", () => ({
  SelectAllStatus: {
    AllAvailable: "allAvailable",
    AllInPage: "allInPage",
    None: "none",
    Some: "some",
  },
}));

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

const BulkTranslationDashboard = (await import("../BulkTranslationDashboard")).default;

function markOf(group: ReturnType<typeof within>, kind: string) {
  return group.getByText(kind).closest("li") as HTMLElement;
}

function tooltipOf(target: HTMLElement): HTMLElement {
  for (let node = target.parentElement; node !== null; node = node.parentElement) {
    const tooltip = node.querySelector<HTMLElement>('[role="tooltip"]');
    if (tooltip !== null) return tooltip;
  }
  throw new Error("no tooltip around the target");
}

async function hintOf(target: HTMLElement) {
  const tooltip = tooltipOf(target);
  expect(tooltip.classList.contains("tooltip--show")).toBe(false);
  fireEvent.mouseEnter(target);
  await waitFor(() => expect(tooltip.classList.contains("tooltip--show")).toBe(true));
  const text = tooltip.textContent;
  fireEvent.mouseLeave(target);
  await waitFor(() => expect(tooltip.classList.contains("tooltip--show")).toBe(false));
  return text;
}

const FAILED = { contents: {}, run: { status: "failed" as const, locales: ["de"] } };
const RUNNING = { contents: {}, run: { status: "running" as const, locales: ["de", "fr"] } };
const GROUP = "Translations in this collection";

function show({
  seeds = { "2": QUEUED },
  stored = [],
  ...world
}: Omit<BulkWorld, "stored"> & { stored?: string[] } = {}) {
  PAYLOAD.selected = [];
  return renderBulkWorld(
    { ...world, seeds, stored: entriesOf(stored) },
    <BulkTranslationDashboard
      collection="pages"
      labels={LABELS}
      locales={CHOICES}
      defaultLocale="en"
    />
  );
}

async function settled(client: { isFetching: () => number }) {
  await waitFor(() => expect(client.isFetching()).toBe(0));
}

async function openPanel() {
  fireEvent.click(await screen.findByRole("button", { name: /^Translate · \d+$/u }));
  return within(await screen.findByRole("dialog"));
}

async function ready(panel: ReturnType<typeof within>) {
  const button = await panel.findByRole("button", { name: /^Translate · \d+$/u });
  await waitFor(() => expect(button.getAttribute("aria-disabled")).not.toBe("true"));
  return button;
}

afterEach(() => {
  cleanup();
  Object.values(PAYLOAD.toast).forEach((fn) => fn.mockClear());
  vi.restoreAllMocks();
});

describe("the strip's marks", () => {
  it("shows a queued mark beside Translate, and draws no zero mark", async () => {
    show();

    const group = within(await screen.findByRole("group", { name: GROUP }));

    expect(markOf(group, "queued").textContent).toMatch(/^1queued/u);
    expect(group.queryByText("translating")).toBeNull();
    expect(group.queryByText("failed")).toBeNull();
    expect(await hintOf(group.getByText("queued"))).toBe("1 document queued");
    expect(group.getByRole("button", { name: "Translate" })).toBeTruthy();
  });

  it("leaves Translate alone, with no group, rule, Cancel or Retry, when nothing is live or failed", async () => {
    const { client } = show({ seeds: {} });

    expect(await screen.findByRole("button", { name: "Translate" })).toBeTruthy();
    await settled(client);

    expect(screen.queryByRole("group")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Cancel/u })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Retry/u })).toBeNull();
  });

  it("shows Translate alone while the first read has not answered", () => {
    show();

    expect(screen.getByRole("button", { name: "Translate" })).toBeTruthy();
    expect(screen.queryByRole("group")).toBeNull();
  });
});

describe("the strip's group", () => {
  it("names each mark by its hint and hidden text, and the marks are not buttons", async () => {
    show({ seeds: { "1": QUEUED, "2": RUNNING, "3": FAILED } });

    const group = within(await screen.findByRole("group", { name: GROUP }));

    const queued = markOf(group, "queued");
    const translating = markOf(group, "translating");
    const failed = markOf(group, "failed");
    expect(queued.textContent).toMatch(/^1queued/u);
    expect(translating.textContent).toMatch(/^1translating/u);
    expect(failed.textContent).toMatch(/^1failed/u);
    for (const mark of [queued, translating, failed]) {
      expect(mark.closest("button")).toBeNull();
      expect(mark.hasAttribute("title")).toBe(false);
    }
    expect(await hintOf(within(queued).getByText("queued"))).toBe("1 document queued");
    expect(await hintOf(within(translating).getByText("translating"))).toBe(
      "1 document translating now"
    );
    expect(await hintOf(within(failed).getByText("failed"))).toBe("1 document failed");
  });

  it("draws each mark as a dot, with no icon: a ring, a pulsing dot, a still red dot", async () => {
    show({ seeds: { "1": QUEUED, "2": RUNNING, "3": FAILED } });

    const group = within(await screen.findByRole("group", { name: GROUP }));

    const dotOf = (kind: string) => markOf(group, kind).querySelector('[class*="indicator"]');
    expect(dotOf("queued")?.className).toContain("ring-indicator");
    expect(dotOf("translating")?.className).toContain("animated");
    expect(dotOf("failed")?.className).toContain("red-indicator");
    expect(dotOf("failed")?.className).not.toContain("animated");
    expect(group.getByRole("list").querySelector("svg")).toBeNull();
  });

  it("counts a document with several running locales once, as translating", async () => {
    show({ seeds: { "2": RUNNING } });

    const group = within(await screen.findByRole("group", { name: GROUP }));

    expect(await hintOf(group.getByText("translating"))).toBe("1 document translating now");
    expect(group.queryByText("queued")).toBeNull();
  });
});

describe("retry absent", () => {
  it("has no failed mark and no Retry button though a failed run is seeded", async () => {
    const { client } = show({ seeds: { "1": FAILED, "2": QUEUED }, retryServed: false });

    expect(await screen.findByRole("button", { name: "Translate" })).toBeTruthy();
    await settled(client);

    const group = within(await screen.findByRole("group", { name: GROUP }));
    expect(markOf(group, "queued").textContent).toMatch(/^1queued/u);
    expect(screen.queryByText("failed")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Retry/u })).toBeNull();
  });

  it("with retry present and a failed document, the mark and the button agree", async () => {
    show({ seeds: { "1": FAILED } });

    const group = within(await screen.findByRole("group", { name: GROUP }));

    expect(await hintOf(group.getByText("failed"))).toBe("1 document failed");
    const retry = group.getByRole("button", { name: "Retry 1 failed" });
    expect(retry.hasAttribute("title")).toBe(false);
    expect(await hintOf(retry)).toBe("Retry 1 failed");
  });
});

const spinnerOf = (button: HTMLElement) => {
  return button.querySelector('[class*="spinner"]');
};

describe("Cancel in the strip", () => {
  it("is named and hinted by what it stops", async () => {
    show({ seeds: { "1": QUEUED, "2": QUEUED } });

    const button = await screen.findByRole("button", { name: "Cancel queued and running (2)" });

    expect(button.hasAttribute("title")).toBe(false);
    expect(await hintOf(button)).toBe("Cancel queued and running (2)");
  });

  it("keeps its name and hint for the whole collection while rows are ticked", async () => {
    PAYLOAD.selected = [1];
    renderBulkWorld(
      { seeds: { "2": QUEUED }, stored: [] },
      <BulkTranslationDashboard
        collection="pages"
        labels={LABELS}
        locales={CHOICES}
        defaultLocale="en"
      />
    );

    const button = await screen.findByRole("button", { name: "Cancel queued and running (1)" });

    expect(button.getAttribute("aria-disabled")).not.toBe("true");
    expect(await hintOf(button)).toBe("Cancel queued and running (1)");
  });
});

describe("retry sends", () => {
  it("one retry for the collection at once, with no dialog, and says how many were put back", async () => {
    const { repository } = show({ seeds: { "1": FAILED } });
    const retry = vi.spyOn(repository, "retryCollection");

    fireEvent.click(await screen.findByRole("button", { name: "Retry 1 failed" }));

    await waitFor(() =>
      expect(PAYLOAD.toast.success).toHaveBeenCalledWith("1 put back on the queue.")
    );
    expect(PAYLOAD.toast.warning).not.toHaveBeenCalled();
    expect(PAYLOAD.toast.error).not.toHaveBeenCalled();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(retry).toHaveBeenCalledWith("pages");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("warns what could not be retried and that more remain", async () => {
    const { repository } = show({ seeds: { "1": FAILED } });
    vi.spyOn(repository, "retryCollection").mockResolvedValue({
      queued: 2,
      skipped: 1,
      more: true,
    });

    fireEvent.click(await screen.findByRole("button", { name: "Retry 1 failed" }));

    await waitFor(() =>
      expect(PAYLOAD.toast.warning).toHaveBeenCalledWith(
        "2 put back on the queue. 1 could not be retried. More remain: retry again."
      )
    );
    expect(PAYLOAD.toast.success).not.toHaveBeenCalled();
  });

  it("errors when nothing was put back and some could not be retried", async () => {
    const { repository } = show({ seeds: { "1": FAILED } });
    vi.spyOn(repository, "retryCollection").mockResolvedValue({
      queued: 0,
      skipped: 1,
      more: false,
    });

    fireEvent.click(await screen.findByRole("button", { name: "Retry 1 failed" }));

    await waitFor(() =>
      expect(PAYLOAD.toast.error).toHaveBeenCalledWith(
        "0 put back on the queue. 1 could not be retried."
      )
    );
    expect(PAYLOAD.toast.warning).not.toHaveBeenCalled();
  });

  it("is busy while the request runs", async () => {
    const { repository } = show({ seeds: { "1": FAILED } });
    await screen.findByRole("button", { name: "Retry 1 failed" });
    const send = repository.retryCollection.bind(repository);
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    vi.spyOn(repository, "retryCollection").mockImplementation(async (collection) => {
      await held;
      return send(collection);
    });

    expect(
      screen.getByRole("button", { name: "Retry 1 failed" }).querySelector("svg")
    ).not.toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Retry 1 failed" }));

    const busy = await screen.findByRole("button", { name: "Retrying…" });
    expect(busy.getAttribute("aria-busy")).toBe("true");
    await waitFor(() => expect(spinnerOf(busy)).not.toBeNull());
    expect(busy.querySelector("svg")).toBeNull();
    release();

    await waitFor(() => expect(screen.queryByRole("button", { name: /^Retry/u })).toBeNull());
    expect(PAYLOAD.toast.success).toHaveBeenCalledWith("1 put back on the queue.");
    expect(document.querySelector('[class*="spinner"]')).toBeNull();
    expect(document.querySelector('[class*="indicator"]')).not.toBeNull();
  });
});

describe("retry fails", () => {
  it.each([
    ["a 501", new ApiRequestError("server", "The runner cannot retry.", { status: 501 })],
    ["any other failure", new Error("The runner is unreachable.")],
  ])("toasts the server message for %s, and the button is operable again", async (_, failure) => {
    const { repository } = show({ seeds: { "1": FAILED } });
    vi.spyOn(repository, "retryCollection").mockRejectedValue(failure);

    fireEvent.click(await screen.findByRole("button", { name: "Retry 1 failed" }));

    await waitFor(() => expect(PAYLOAD.toast.error).toHaveBeenCalledWith(failure.message));
    expect(PAYLOAD.toast.error).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("alert")).toBeNull();
    await waitFor(() =>
      expect(
        screen.getByRole("button", { name: "Retry 1 failed" }).getAttribute("aria-disabled")
      ).toBe("false")
    );
  });
});

describe("one read", () => {
  it("serves Cancel, the marks and Retry from one read of the collection", async () => {
    const { client } = show({ seeds: { "1": FAILED, "2": QUEUED } });

    await screen.findByRole("group", { name: GROUP });
    await screen.findByRole("button", { name: "Retry 1 failed" });
    await screen.findByRole("button", { name: "Cancel queued and running (1)" });

    const reads = client.getQueryCache().findAll({ queryKey: translationKeys.collection("pages") });
    expect(reads.map((read) => read.getObserversCount())).toEqual([1]);
  });

  it("updates the marks once Translate settles, without waiting for the poll", async () => {
    const { client } = show({ seeds: {}, stored: ["3"] });
    await screen.findByRole("button", { name: "Translate · 1" });
    await settled(client);
    expect(screen.queryByRole("group", { name: GROUP })).toBeNull();

    fireEvent.click(await ready(await openPanel()));

    const group = within(await screen.findByRole("group", { name: GROUP }));
    expect(await hintOf(group.getByText("queued"))).toBe("1 document queued");
  });
});

describe("a failed status read", () => {
  const UNREAD = "Couldn’t check for queued runs.";

  async function failTheRead(world: Parameters<typeof show>[0] = {}) {
    const shown = show(world);
    await screen.findByRole("group", { name: GROUP });
    const read = vi.spyOn(shown.repository, "getCollectionStatus");
    read.mockRejectedValue(new Error("down"));
    await shown.client.invalidateQueries();
    return { ...shown, read };
  }

  it("shows for a user who may translate but not cancel", async () => {
    await failTheRead({ abilities: { ...EVERY_ABILITY, cancel: false } });

    expect((await screen.findByRole("alert")).textContent).toContain(UNREAD);
    expect(screen.queryByRole("button", { name: /^Cancel/u })).toBeNull();
  });

  it("sits below the row, outside the group, with the last good marks still shown", async () => {
    await failTheRead();

    const alert = await screen.findByRole("alert");
    const group = screen.getByRole("group", { name: GROUP });
    expect(within(group).getByText("queued")).toBeTruthy();
    expect(group.contains(alert)).toBe(false);
    expect(group.compareDocumentPosition(alert) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole("button", { name: "Translate" }).contains(alert)).toBe(false);
  });

  it("shows below the strip when the very first read fails, with no earlier marks", async () => {
    vi.spyOn(InMemoryTranslationRepository.prototype, "getCollectionStatus").mockRejectedValue(
      new Error("down")
    );
    show();

    const alert = await screen.findByRole("alert");

    expect(alert.textContent).toContain(UNREAD);
    expect(screen.getByRole("button", { name: "Translate" }).contains(alert)).toBe(false);
    expect(screen.queryByRole("group", { name: GROUP })).toBeNull();
  });

  it("asks for the status again on Try again", async () => {
    const { read } = await failTheRead();
    await screen.findByRole("alert");
    const before = read.mock.calls.length;

    fireEvent.click(screen.getByRole("button", { name: "Try again" }));

    await waitFor(() => expect(read.mock.calls.length).toBeGreaterThan(before));
  });
});

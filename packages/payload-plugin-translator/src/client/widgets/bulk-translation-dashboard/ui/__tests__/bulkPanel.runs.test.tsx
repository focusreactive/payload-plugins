// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InMemoryTranslationRepository } from "../../../../entities/translation/__tests__/InMemoryTranslationRepository.fixture";
import {
  CHOICES,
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
const STRIP = "Translations in this collection";
const HEADER = "In this collection";

function show({
  seeds = { "2": QUEUED },
  ticked = [],
  ...world
}: Omit<BulkWorld, "stored"> & { ticked?: number[] } = {}) {
  PAYLOAD.selected = ticked;
  return renderBulkWorld(
    { ...world, seeds, holdsRuns: true, stored: entriesOf(["3"]) },
    <BulkTranslationDashboard
      collection="pages"
      labels={LABELS}
      locales={CHOICES}
      defaultLocale="en"
    />
  );
}

async function openPanel() {
  fireEvent.click(await screen.findByRole("button", { name: /^Translate · \d+$/u }));
  return within(await screen.findByRole("dialog"));
}

async function settled(client: { isFetching: () => number }) {
  await waitFor(() => expect(client.isFetching()).toBe(0));
}

function marksOf(group: HTMLElement) {
  return within(group)
    .getAllByRole("listitem")
    .map((mark) => mark.textContent?.replace(mark.querySelector("aside")?.textContent ?? "", ""));
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("the panel header's marks", () => {
  it("shows the same marks, counts and hints as the strip, after the text", async () => {
    show({ seeds: { "1": QUEUED, "2": RUNNING, "3": FAILED } });
    const strip = await screen.findByRole("group", { name: STRIP });
    const panel = await openPanel();

    const header = await panel.findByRole("group", { name: HEADER });

    expect(marksOf(header)).toEqual(marksOf(strip));
    expect(marksOf(header)).toEqual(["1queued", "1translating", "1failed"]);
    expect(header.textContent).toMatch(/^In this collection/u);
    expect(await hintOf(within(header).getByText("queued"))).toBe("1 document queued");
    expect(await hintOf(within(header).getByText("failed"))).toBe("1 document failed");
    expect(within(header).getByText(HEADER).closest("header")).toBe(
      panel.getByRole("heading", { level: 2 }).closest("header")
    );
  });

  it("holds no button, and the marks are not buttons", async () => {
    show({ seeds: { "1": QUEUED, "2": RUNNING, "3": FAILED } });
    const panel = await openPanel();

    const header = await panel.findByRole("group", { name: HEADER });

    expect(within(header).queryAllByRole("button")).toEqual([]);
    expect(header.querySelectorAll("button")).toHaveLength(0);
  });

  it("shows nothing when nothing is live or failed, and before the first read answers", async () => {
    const { client } = show({ seeds: {} });
    const panel = await openPanel();
    await settled(client);

    expect(panel.queryByRole("group", { name: HEADER })).toBeNull();
    expect(panel.queryByText(HEADER)).toBeNull();
    cleanup();

    vi.spyOn(InMemoryTranslationRepository.prototype, "getCollectionStatus").mockReturnValue(
      new Promise(() => {})
    );
    show();
    const early = await openPanel();
    expect(early.queryByRole("group", { name: HEADER })).toBeNull();
    expect(early.queryByText(HEADER)).toBeNull();
  });

  it("shows no failed mark when retry is absent", async () => {
    const { client } = show({ seeds: { "1": FAILED, "2": QUEUED }, retryServed: false });
    const panel = await openPanel();
    await settled(client);

    const header = await panel.findByRole("group", { name: HEADER });

    expect(marksOf(header)).toEqual(["1queued"]);
    expect(within(header).queryByText("failed")).toBeNull();
  });

  it("follows the one query: it goes when Cancel in the strip empties the live documents", async () => {
    const { repository } = show({ seeds: { "2": QUEUED }, ticked: [2] });
    const panel = await openPanel();
    await panel.findByRole("group", { name: HEADER });
    const cancel = vi.spyOn(repository, "cancel");

    fireEvent.click(await screen.findByRole("button", { name: "Cancel queued and running (1)" }));
    const step = within(await screen.findByRole("dialog", { name: "Cancel queued runs in pages" }));
    fireEvent.click(await step.findByRole("button", { name: "Stop 1 run" }));

    await waitFor(() => expect(cancel).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.queryByRole("group", { name: STRIP })).toBeNull());
    await waitFor(() => expect(panel.queryByRole("group", { name: HEADER })).toBeNull());
  });
});

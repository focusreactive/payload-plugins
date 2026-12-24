import type { CollectionConfig, Config, PayloadRequest } from "payload";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import type { ViewerListArgs } from "../src/viewer-list";
import { memoryLists } from "./viewer-list-memory";

vi.mock("@payloadcms/ui", () => ({
  Link: ({ href, children }: { href: string; children: ReactNode }) =>
    createElement("a", { href }, children),
  useConfig: () => ({
    config: { routes: { admin: "/admin" } },
    getEntityConfig: () => ({
      fields: [
        { name: "reference", type: "text", label: "Reference" },
        { name: "createdAt", type: "date", label: "Created At" },
      ],
    }),
  }),
  useTranslation: () => ({
    i18n: { language: "en", fallbackLanguage: "en", t: (key: string) => key },
    t: (key: string) => key,
  }),
}));

vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));

const { applyLists } = await import("../src/list/config");
const { loadChips } = await import("../src/list/PresetChips");
const { StatusCell } = await import("../src/list/StatusCell");
const { StackedCell } = await import("../src/list/StackedCell");

const CHIPS = "@focus-reactive/payload-plugin-admin-kit/rsc#PresetChips";

const quoteRows = [
  ...Array.from({ length: 15 }, (_, index) => ({ id: `n${index}`, status: "new" })),
  ...Array.from({ length: 53 }, (_, index) => ({ id: `q${index}`, status: "quoted" })),
  ...Array.from({ length: 122 }, (_, index) => ({ id: `w${index}`, status: "won" })),
];

const preset = (id: string, title: string, isShared: boolean, status: string) => ({
  id,
  title,
  isShared,
  relatedCollection: "quotes",
  createdAt: "2026-11-01",
  where: { status: { equals: status } },
});

const presets = [
  preset("p-new", "New", true, "new"),
  preset("p-quoted", "Quoted", true, "quoted"),
  preset("p-mine", "Mine", false, "mine"),
  preset("p-private", "Private", false, "new"),
];

const memories = new WeakMap<object, ReturnType<typeof memoryLists>>();
const memoryOf = (req: PayloadRequest) => {
  const known = memories.get(req);
  if (known) {
    return known;
  }
  const memory = memoryLists({ quotes: quoteRows, "payload-query-presets": presets });
  memories.set(req, memory);
  return memory;
};

vi.mock("../src/viewer-list", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/viewer-list")>()),
  viewerList: (req: PayloadRequest, args: ViewerListArgs) => memoryOf(req).open(args),
}));
vi.mock("../src/saved-view", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/saved-view")>()),
  savedViews: (req: PayloadRequest) => memoryOf(req).savedViews,
}));

const fakeReq = () => ({ i18n: { t: (key: string) => key } }) as unknown as PayloadRequest;

const collection = (slug: string, extra: Partial<CollectionConfig> = {}): CollectionConfig => ({
  slug,
  fields: [],
  enableQueryPresets: true,
  ...extra,
});

describe("applyLists", () => {
  const config = {
    collections: [
      collection("quotes", { admin: { components: { beforeListTable: ["./Own#Own"] } } }),
      collection("pages"),
    ],
  } as Config;

  it("puts the chips before the list table of each listed collection, after its own slot", () => {
    const next = applyLists(config, {
      lists: { quotes: { chips: { presets: ["New", "Quoted"] } } },
    });
    const quotes = next.collections?.find((entry) => entry.slug === "quotes");
    expect(quotes?.admin?.components?.beforeListTable).toEqual([
      "./Own#Own",
      { path: CHIPS, clientProps: { presets: ["New", "Quoted"] } },
    ]);
    expect(next.collections?.find((entry) => entry.slug === "pages")).toEqual(collection("pages"));
  });

  it("adds the chips once when the plugin runs twice", () => {
    const options = { lists: { quotes: { chips: { presets: ["New"] } } } };
    const twice = applyLists(applyLists(config, options), options);
    const slot = twice.collections?.find((entry) => entry.slug === "quotes")?.admin?.components
      ?.beforeListTable as unknown[];
    expect(slot.filter((entry) => typeof entry === "object")).toHaveLength(1);
  });

  it("leaves the config alone without lists", () => {
    expect(applyLists(config, {})).toBe(config);
  });

  it("names a listed slug that is not a collection", () => {
    expect(() => applyLists(config, { lists: { quote: { chips: { presets: ["New"] } } } })).toThrow(
      /lists\.quote/u
    );
    expect(() =>
      applyLists(config, { lists: { pages: { chips: { presets: ["New"] } } } })
    ).not.toThrow();
  });
});

describe("preset chips", () => {
  it("shows a chip per shared preset, in the configured order, with the count of its list", async () => {
    const req = fakeReq();
    const chips = await loadChips(req, {
      collection: "quotes",
      presets: ["Quoted", "Mine", "New", "Missing"],
      active: "p-new",
    });
    const quoted = { id: "p-quoted", where: { status: { equals: "quoted" } } };
    const fresh = { id: "p-new", where: { status: { equals: "new" } } };
    expect(chips).toEqual([
      {
        key: "p-quoted",
        label: "Quoted",
        count: 53,
        href: `memory:quotes?${JSON.stringify({ collection: "quotes", savedView: quoted })}`,
        active: false,
      },
      {
        key: "p-new",
        label: "New",
        count: 15,
        href: `memory:quotes?${JSON.stringify({ collection: "quotes", savedView: fresh })}`,
        active: true,
      },
      {
        key: "all",
        label: "adminKit:listAll",
        count: 190,
        href: 'memory:quotes?{"collection":"quotes"}',
        active: false,
      },
    ]);
    expect(memoryOf(req).lookups.map((lookup) => lookup.title)).toEqual([
      "Quoted",
      "Mine",
      "New",
      "Missing",
    ]);
  });

  it("marks All as current when no preset is applied", async () => {
    const chips = await loadChips(fakeReq(), { collection: "quotes", presets: ["New"] });
    expect(chips.map((chip) => [chip.key, chip.active])).toEqual([
      ["p-new", false],
      ["all", true],
    ]);
  });

  it("marks All as current when the stored preset is empty", async () => {
    const chips = await loadChips(fakeReq(), {
      collection: "quotes",
      presets: ["New"],
      active: "",
    });
    expect(chips.map((chip) => [chip.key, chip.active])).toEqual([
      ["p-new", false],
      ["all", true],
    ]);
  });

  it("marks no chip as current when the stored preset is not one of the chips", async () => {
    const chips = await loadChips(fakeReq(), {
      collection: "quotes",
      presets: ["New"],
      active: "p-private",
    });
    expect(chips.map((chip) => [chip.key, chip.active])).toEqual([
      ["p-new", false],
      ["all", false],
    ]);
  });

  it("marks All as current when the stored preset no longer reads, as Payload then applies none", async () => {
    const req = fakeReq();
    const chips = await loadChips(req, {
      collection: "quotes",
      presets: ["New"],
      active: "p-deleted",
    });
    expect(chips.map((chip) => [chip.key, chip.active])).toEqual([
      ["p-new", false],
      ["all", true],
    ]);
    expect(memoryOf(req).probes).toEqual(["p-deleted"]);
  });

  it("reads the stored preset only when it matches no chip", async () => {
    for (const active of ["p-new", "", undefined]) {
      const req = fakeReq();
      await loadChips(req, { collection: "quotes", presets: ["New"], active });
      expect(memoryOf(req).probes).toEqual([]);
    }
  });
});

const statusField = {
  name: "status",
  type: "select",
  label: "Request status",
  options: [
    { label: "New", value: "new" },
    { label: "In progress", value: "inProgress" },
    { label: { en: "Quoted" }, value: "quoted" },
  ],
};

const i18n = { language: "en", fallbackLanguage: "en", t: (key: string) => key };

const cellProps = {
  collectionSlug: "quotes",
  field: statusField,
  i18n,
  payload: { config: { routes: { admin: "/admin" } } },
  rowData: { id: 7, company: "Slow Hour Kitchen", fullName: "Sam Ortiz", country: "Spain" },
};

const html = (element: ReactNode) => renderToStaticMarkup(element as ReactElement);

describe("cells", () => {
  it("renders a status as a toned dot and the option's label", () => {
    const markup = html(
      StatusCell({
        ...cellProps,
        cellData: "inProgress",
        tones: { inProgress: "warning" },
      } as never)
    );
    expect(markup).toContain('data-tone="warning"');
    expect(markup).toContain("In progress");
    expect(html(StatusCell({ ...cellProps, cellData: "quoted" } as never))).toContain(
      'data-tone="neutral"'
    );
  });

  it("renders two lines, joining the secondary fields and skipping empty ones", () => {
    const markup = html(
      StackedCell({
        ...cellProps,
        field: { name: "company", type: "text" },
        cellData: "Slow Hour Kitchen",
        secondary: "fullName,phone,country",
      } as never)
    );
    expect(markup).toContain("Slow Hour Kitchen");
    expect(markup).toContain("Sam Ortiz · Spain");
  });

  it("links the first line on the list's linked column and sets mono", () => {
    const markup = html(
      StackedCell({
        ...cellProps,
        field: { name: "reference", type: "text" },
        cellData: "Q-2026-0152",
        secondary: "",
        mono: true,
        link: true,
      } as never)
    );
    expect(markup).toContain('href="/admin/collections/quotes/7"');
    expect(markup).toContain("admin-kit-stacked--mono");
    expect(markup).not.toContain("admin-kit-stacked__secondary");
  });
});

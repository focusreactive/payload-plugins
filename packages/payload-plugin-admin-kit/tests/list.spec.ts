import type { CollectionConfig, Config, PayloadRequest } from "payload";
import { createElement, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { ViewerListArgs } from "../src/viewer-list.js";
import { memoryLists } from "./viewer-list-memory.js";

const field = { value: "new" as unknown, setValue: vi.fn() };

vi.mock("@payloadcms/ui", () => ({
  FieldError: () => null,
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
  useDocumentInfo: () => ({
    collectionSlug: "quotes",
    savedDocumentData: { reference: "Q-2026-0191", createdAt: "2026-12-01T17:34:00.000Z" },
  }),
  useField: () => ({ ...field, showError: false }),
  useTranslation: () => ({
    i18n: { language: "en", fallbackLanguage: "en", t: (key: string) => key },
    t: (key: string) => key,
  }),
}));

vi.mock("@payloadcms/next/rsc", () => ({}));
vi.mock("@payloadcms/next/client", () => ({}));

const { applyLists } = await import("../src/list/config.js");
const { presetWhere } = await import("../src/data.js");
const { loadChips } = await import("../src/list/PresetChips.js");
const { devWarnings } = await import("../src/warnings.js");
const { StatusCell } = await import("../src/list/StatusCell.js");
const { StackedCell } = await import("../src/list/StackedCell.js");
const { StatusSteps } = await import("../src/list/StatusSteps.js");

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

vi.mock("../src/viewer-list.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/viewer-list.js")>()),
  viewerList: (req: PayloadRequest, args: ViewerListArgs) => memoryOf(req).open(args),
}));
vi.mock("../src/saved-view.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/saved-view.js")>()),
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

  it("names a listed slug that is not a collection, or one without query presets", () => {
    expect(() => applyLists(config, { lists: { quote: { chips: { presets: ["New"] } } } })).toThrow(
      /lists\.quote/u
    );
    expect(() =>
      applyLists(config, { lists: { pages: { chips: { presets: ["New"] } } } })
    ).not.toThrow();
    const without = { collections: [collection("pages", { enableQueryPresets: false })] } as Config;
    expect(() =>
      applyLists(without, { lists: { pages: { chips: { presets: ["New"] } } } })
    ).toThrow(/enableQueryPresets/u);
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

describe("chip dev warnings", () => {
  const warningsFor = (totalDocs: number) => {
    const count = vi.fn(async () => ({ totalDocs }));
    const payload = {
      config: {
        collections: [{ slug: "quotes", admin: {}, flattenedFields: [] }],
        globals: [],
        admin: { user: "users", dashboard: {} },
      },
      collections: {
        quotes: { config: { enableQueryPresets: true } },
        "payload-query-presets": {},
      },
      count,
    } as never;
    return {
      count,
      warnings: devWarnings(payload, { lists: { quotes: { chips: { presets: ["Waiting"] } } } }),
    };
  };

  it("names a chip whose title matches no shared preset", async () => {
    const { count, warnings } = warningsFor(0);
    expect(await warnings).toEqual([
      'admin-kit: list chip "Waiting" names the preset "Waiting" on "quotes", but no shared preset has that title, so the chip is hidden. Create the preset in the list and share it with everyone, or fix the title in lists.quotes.chips.presets.',
    ]);
    expect(count).toHaveBeenCalledWith(
      expect.objectContaining({ where: presetWhere({ collection: "quotes", preset: "Waiting" }) })
    );
  });

  it("names a chip title that more than one shared preset carries", async () => {
    expect(await warningsFor(2).warnings).toEqual([
      'admin-kit: 2 shared presets on "quotes" are titled "Waiting"; list chip "Waiting" uses the oldest. Rename the others.',
    ]);
  });

  it("stays silent for a chip title one shared preset carries", async () => {
    expect(await warningsFor(1).warnings).toEqual([]);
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

type Element = { type: unknown; props: Record<string, unknown> & { children?: unknown } };

const inputs = (node: unknown): Element["props"][] => {
  if (Array.isArray(node)) {
    return node.flatMap(inputs);
  }
  if (!node || typeof node !== "object" || !("props" in node)) {
    return [];
  }
  const element = node as Element;
  if (typeof element.type === "function") {
    return inputs((element.type as (props: unknown) => unknown)(element.props));
  }
  const own = element.type === "input" ? [element.props] : [];
  return [...own, ...inputs(element.props.children)];
};

describe("status steps", () => {
  beforeEach(() => {
    field.value = "new";
    field.setValue.mockClear();
  });

  const steps = () =>
    StatusSteps({ field: statusField, path: "status", dates: ["reference", "createdAt"] } as never);

  it("checks the step holding the select's value and shows the listed dates", () => {
    const markup = html(steps());
    expect(inputs(steps()).map((input) => [input.value, input.checked])).toEqual([
      ["new", true],
      ["inProgress", false],
      ["quoted", false],
    ]);
    expect(markup).toContain("Request status");
    expect(markup).toContain("Q-2026-0191");
    expect(markup).toMatch(/Dec.*2026.*UTC/u);
  });

  it("writes the picked step back to the select", () => {
    const quoted = inputs(steps()).find((input) => input.value === "quoted");
    expect(quoted).toBeDefined();
    (quoted?.onChange as (() => void) | undefined)?.();
    expect(field.setValue).toHaveBeenCalledWith("quoted");
  });
});

import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

import type { TranslatorAccess } from "../../../types/TranslatorAccess.types.js";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

// Both client components import `@payloadcms/ui`, whose CSS the node environment cannot load.
vi.mock("../translate-document/ui/TranslateDocument.js", () => ({ default: () => null }));
vi.mock("../bulk-translation-dashboard/ui/BulkTranslationDashboard.js", () => ({
  default: () => null,
}));

const TranslateDocumentServer = (
  await import("../translate-document/ui/TranslateDocument.server.js")
).default;
const BulkTranslationDashboardServer = (
  await import("../bulk-translation-dashboard/ui/BulkTranslationDashboard.server.js")
).default;

type DocumentProps = Parameters<typeof TranslateDocumentServer>[0];
type DashboardProps = Parameters<typeof BulkTranslationDashboardServer>[0];

const answering = (answer: unknown): TranslatorAccess =>
  ({
    translate: vi.fn().mockResolvedValue(answer),
    translateInBulk: vi.fn().mockResolvedValue(answer),
    publish: vi.fn().mockResolvedValue(answer),
    manageJobs: vi.fn().mockResolvedValue(answer),
  }) as unknown as TranslatorAccess;

const exploding = (): TranslatorAccess =>
  ({
    translate: vi.fn().mockRejectedValue(new Error("guard exploded")),
    translateInBulk: vi.fn().mockRejectedValue(new Error("guard exploded")),
    publish: vi.fn().mockRejectedValue(new Error("guard exploded")),
    manageJobs: vi.fn().mockRejectedValue(new Error("guard exploded")),
  }) as unknown as TranslatorAccess;

const payload = {
  config: { localization: false },
  collections: { posts: { config: { slug: "posts", fields: [] } } },
};

const documentProps = (access: TranslatorAccess): DocumentProps =>
  ({
    access,
    id: "d1",
    user: { id: "u1" },
    payload,
    collection: { slug: "posts", fields: [] },
  }) as unknown as DocumentProps;

const dashboardProps = (access: TranslatorAccess): DashboardProps =>
  ({
    access,
    collectionSlug: "posts",
    user: { id: "u1" },
    payload,
  }) as unknown as DashboardProps;

const widgets = [
  [
    "the per-document panel",
    (a: TranslatorAccess) => TranslateDocumentServer(documentProps(a)),
    "translate",
  ],
  [
    "the bulk dashboard",
    (a: TranslatorAccess) => BulkTranslationDashboardServer(dashboardProps(a)),
    "translateInBulk",
  ],
] as const;

describe("the admin widgets ask the guard the way every other entry point does", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each(widgets)("%s asks the capability its own button spends", async (_name, render, asked) => {
    const guard = answering(true);

    await render(guard);

    expect(
      guard[asked],
      "a control that offers an action the route then refuses is a button that only disappoints"
    ).toHaveBeenCalled();
    const unasked = asked === "translate" ? "translateInBulk" : "translate";
    expect(guard[unasked]).not.toHaveBeenCalled();
  });

  it.each(widgets)("%s renders something when allowed", async (_name, render) => {
    expect(await render(answering(true))).not.toBeNull();
  });

  it.each(widgets)("%s renders nothing when refused", async (_name, render) => {
    expect(await render(answering(false))).toBeNull();
  });

  it.each(widgets)(
    "%s renders nothing for a truthy answer that is not true",
    async (_name, render) => {
      expect(await render(answering("yes"))).toBeNull();
    }
  );

  it.each(widgets)(
    "%s renders nothing when the guard throws, rather than failing the page",
    async (_name, render) => {
      expect(await render(exploding())).toBeNull();
    }
  );
});

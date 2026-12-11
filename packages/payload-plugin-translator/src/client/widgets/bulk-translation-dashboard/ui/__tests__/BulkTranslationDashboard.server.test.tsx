import { isValidElement } from "react";
import { describe, expect, it, vi } from "vitest";

import type { TranslatorAccess } from "../../../../../types/TranslatorAccess.types.js";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("../BulkTranslationDashboard.js", () => ({ default: () => null }));

const BulkTranslationDashboardServer = (await import("../BulkTranslationDashboard.server.js"))
  .default;

type Props = Parameters<typeof BulkTranslationDashboardServer>[0];

const guard = () => {
  const translateInBulk = vi.fn().mockResolvedValue(true);
  return { translateInBulk, access: { translateInBulk } as unknown as TranslatorAccess };
};

const propsOf = (access: TranslatorAccess, segments: string[]): Props =>
  ({
    access,
    collectionSlug: "posts",
    user: { id: "u1" },
    i18n: { language: "en", fallbackLanguage: "en", t: () => "" },
    payload: { config: { localization: false }, collections: { posts: { config: {} } } },
    params: { segments },
  }) as unknown as Props;

describe("where the bulk widget is off on the server", () => {
  it("renders nothing in the trash view, before it asks the guard", async () => {
    const { translateInBulk, access } = guard();

    const rendered = await BulkTranslationDashboardServer(
      propsOf(access, ["collections", "posts", "trash"])
    );

    expect(rendered).toBeNull();
    expect(translateInBulk).not.toHaveBeenCalled();
  });

  it("renders in the collection list", async () => {
    const { access } = guard();

    const rendered = await BulkTranslationDashboardServer(
      propsOf(access, ["collections", "posts"])
    );

    expect(rendered).not.toBeNull();
  });

  it("renders when the list's route carries no segments", async () => {
    const { access } = guard();
    const props = { ...propsOf(access, []), params: undefined } as unknown as Props;

    expect(await BulkTranslationDashboardServer(props)).not.toBeNull();
  });
});

describe("what crosses to the client", () => {
  const withLabels = (labels: unknown): Props =>
    ({
      ...propsOf(guard().access, ["collections", "posts"]),
      i18n: { language: "de", fallbackLanguage: "en", t: () => "" },
      payload: {
        config: { localization: false },
        collections: { posts: { config: { labels } } },
      },
    }) as unknown as Props;

  const labelsOf = async (props: Props) => {
    const rendered = await BulkTranslationDashboardServer(props);
    return isValidElement<{ labels: unknown }>(rendered) ? rendered.props.labels : undefined;
  };

  it("is the collection's own labels as plain text in the admin's language", async () => {
    const labels = await labelsOf(
      withLabels({ singular: { en: "Post", de: "Beitrag" }, plural: "Posts" })
    );

    expect(labels).toEqual({ singular: "Beitrag", plural: "Posts" });
  });

  it("is no label for a collection that sets none", async () => {
    expect(await labelsOf(withLabels(undefined))).toEqual({ singular: null, plural: null });
  });
});

import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";

import TranslateDocumentServer from "../TranslateDocument.server.js";

vi.mock("../TranslateDocument.js", () => ({ default: () => null }));

type ServerProps = Parameters<typeof TranslateDocumentServer>[0];

const payload = {
  config: {
    localization: {
      defaultLocale: "en",
      locales: [
        { code: "en", label: "English" },
        { code: "de", label: "German" },
      ],
    },
  },
};

const served = async (props: Record<string, unknown>) => {
  const answer = await TranslateDocumentServer({ payload, ...props } as unknown as ServerProps);
  return answer as ReactElement<{ document: unknown }> | null;
};

describe("the panel's server component", () => {
  it("renders the panel on a global's edit view, which has no id, addressed by the global's slug", async () => {
    const panel = await served({ globalSlug: "header" });

    expect(panel?.props.document).toEqual({ kind: "global", global: "header" });
  });

  it("renders the panel on a saved collection document, addressed by collection and id", async () => {
    const panel = await served({ collectionSlug: "pages", id: 7 });

    expect(panel?.props.document).toEqual({ kind: "collection", collection: "pages", id: "7" });
  });

  it("renders nothing on a collection document that has no id yet", async () => {
    expect(await served({ collectionSlug: "pages" })).toBeNull();
  });
});

import type { ReactNode } from "react";

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const demo = vi.hoisted(() => ({
  draft: true,
  findByIDOrNull: vi.fn(async () => null),
  providerProps: null as Record<string, unknown> | null,
}));

vi.mock("next/headers", () => ({
  draftMode: async () => ({ isEnabled: demo.draft }),
  headers: async () => new Headers(),
}));

vi.mock("@/dal", () => ({
  PAGE_RENDER_DEPTH: 3,
  getSite: async () => ({ findByIDOrNull: demo.findByIDOrNull }),
  getSiteReader: async () => ({ draft: demo.draft, user: null }),
}));

vi.mock("@/blocks/contentBlockComponents", () => ({ renderContentBlock: () => null }));

vi.mock("@/lib/utils/resolveLocale", () => ({ resolveLocale: async () => "en" }));

vi.mock("@/components/VisualEditingSession/useCoalescedRouterRefresh", () => ({
  useCoalescedRouterRefresh: () => () => undefined,
}));

vi.mock("@focus-reactive/payload-plugin-visual-editing/client", () => ({
  VisualEditing: {
    Provider: ({ children, ...props }: { children: ReactNode }) => {
      demo.providerProps = props;
      return children;
    },
  },
}));

const { GlobalBlockRenderer } = await import("@/blocks/GlobalSectionSlot/GlobalBlockRenderer");
const { VisualEditingSession } = await import("@/components/VisualEditingSession");

beforeEach(() => {
  demo.findByIDOrNull.mockClear();
  demo.providerProps = null;
});

describe("the content a draft page shows from other documents", () => {
  it("reads a global block marked for visual editing in draft mode", async () => {
    demo.draft = true;

    await GlobalBlockRenderer({ referenceId: 15 });

    expect(demo.findByIDOrNull).toHaveBeenCalledWith(
      expect.objectContaining({ context: { visualEditing: true }, draft: true, id: 15 })
    );
  });

  it("reads a published global block without markers", async () => {
    demo.draft = false;

    await GlobalBlockRenderer({ referenceId: 15 });

    expect(demo.findByIDOrNull).toHaveBeenCalledWith(
      expect.objectContaining({ context: { visualEditing: false }, draft: false })
    );
  });
});

describe("the visual editing session of the site", () => {
  it("runs in every tab of a draft for a signed-in editor, such as the tab of the Preview button", () => {
    renderToStaticMarkup(<VisualEditingSession isEditorSignedIn>page</VisualEditingSession>);

    expect(demo.providerProps).toMatchObject({ available: true, framedOnly: false });
  });

  it("runs only in the Live Preview frame and its pop-up window for a draft read without a signed-in editor", () => {
    renderToStaticMarkup(
      <VisualEditingSession isEditorSignedIn={false}>page</VisualEditingSession>
    );

    expect(demo.providerProps).toMatchObject({ available: true, framedOnly: true });
  });
});

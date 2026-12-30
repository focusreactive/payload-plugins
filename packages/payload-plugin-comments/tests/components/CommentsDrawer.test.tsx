// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommentsDrawer } from "../../src/components/CommentsDrawer";
import { DRAWER_OPENING_TIME } from "../../src/constants";

const { route, open, scroll } = vi.hoisted(() => ({
  route: { mode: "document", comment: "3" },
  open: vi.fn(),
  scroll: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams({ comment: route.comment }),
  usePathname: () => "/admin/collections/pages/5",
}));

vi.mock("@payloadcms/ui", () => ({
  Button: ({ children }: { children: ReactNode }) => <button type="button">{children}</button>,
  useModal: () => ({ modalState: {}, containerRef: { current: null } }),
  useLocale: () => ({ code: "en" }),
  useAuth: () => ({ user: { id: 8 } }),
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en" } }),
  Drawer: ({ children }: { children: ReactNode }) => children,
}));

vi.mock("../../src/providers/UnreadMentionsProvider", () => ({
  useUnreadMentions: () => ({ isMarkedRead: () => false }),
}));
vi.mock("../../src/providers/CommentsDrawerProvider", () => ({
  useCommentsDrawer: () => ({ open }),
}));
vi.mock("../../src/providers/CommentsProvider", () => ({
  useComments: () => ({ mode: route.mode, documentId: 5, collectionSlug: "pages" }),
}));
vi.mock("../../src/providers/CommentsFilterProvider", () => ({
  useCommentsFilter: () => ({ filters: { showResolved: false, onlyMyThreads: false } }),
}));
vi.mock("../../src/api/queries/useCapabilitiesQuery", () => ({
  useCapabilities: () => ({ view: true }),
}));
vi.mock("../../src/api/queries/useFieldLabelsQuery", () => ({
  useFieldLabelsQuery: () => ({}),
}));
vi.mock("../../src/api/queries/useCommentsQuery", () => ({
  useCommentsQuery: () => ({
    data: [
      { id: 1, text: "First", createdAt: "2026-03-01" },
      { id: 2, text: "Hidden", locale: "de", createdAt: "2026-03-01" },
      { id: 3, text: "Selected", fieldPath: "title", isResolved: true, createdAt: "2026-03-01" },
    ],
  }),
}));
vi.mock("../../src/components/CommentItem/ToolsPanel", () => ({ ToolsPanel: () => null }));
vi.mock("../../src/components/CommentItem/StrikethoroughOverlay", () => ({
  StrikethoroughOverlay: () => null,
}));
vi.mock("../../src/components/CommentEditor", () => ({ CommentEditor: () => null }));
vi.mock("../../src/utils/comment/useObserveCommentRead", () => ({
  useObserveCommentRead: () => {},
}));
vi.mock("../../src/components/CommentsPanel/components/GlobalView", () => ({
  GlobalView: () => null,
}));

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
  route.mode = "document";
  route.comment = "3";
});

describe("links to comments", () => {
  it("opens a collapsed field and focuses even a resolved comment once per link", () => {
    vi.useFakeTimers();
    localStorage.setItem("payload-comments-collapsed", JSON.stringify({ "pages-5-title": true }));
    HTMLElement.prototype.scrollIntoView = scroll;
    const { rerender } = render(<CommentsDrawer slug="test" />);
    act(() => vi.advanceTimersByTime(DRAWER_OPENING_TIME));
    expect(screen.getByText("Selected").closest("[tabindex]")).toBe(document.activeElement);
    expect(scroll).toHaveBeenCalledOnce();
    rerender(<CommentsDrawer slug="test" />);
    expect(open).toHaveBeenCalledOnce();
    route.comment = "1";
    rerender(<CommentsDrawer slug="test" />);
    act(() => vi.advanceTimersByTime(DRAWER_OPENING_TIME));
    expect(screen.getByText("First").closest("[tabindex]")).toBe(document.activeElement);
    expect(open).toHaveBeenCalledTimes(2);
  });

  it.each(["2", "999"])(
    "does not recover a comment outside the current list or locale (%s)",
    (id) => {
      route.comment = id;
      render(<CommentsDrawer slug="test" />);
      expect(screen.getByRole("status").textContent).toBe("comments:unavailableComment");
      expect(screen.queryByText("Hidden")).toBeNull();
      expect(screen.queryByText("Selected")).toBeNull();
    }
  );

  it.each([
    ["global", "3"],
    ["document", "3junk"],
    ["document", "0"],
  ])("ignores %s with id %s", (mode, id) => {
    route.mode = mode;
    route.comment = id;
    render(<CommentsDrawer slug="test" />);
    expect(open).not.toHaveBeenCalled();
  });
});

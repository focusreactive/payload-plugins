// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommentItem } from "../../src/components/CommentItem";
import type { Comment } from "../../src/types";

vi.mock("@payloadcms/ui", () => {
  const translation = { t: (key: string) => key, i18n: { language: "en" } };
  return {
    Button: ({
      children,
      el,
      url,
      newTab,
      size,
      buttonStyle,
    }: React.ComponentProps<typeof import("@payloadcms/ui").Button>) =>
      el === "anchor" ? (
        <a
          href={url}
          data-size={size}
          data-style={buttonStyle}
          target={newTab ? "_blank" : undefined}
          rel="noopener noreferrer"
        >
          {children}
        </a>
      ) : (
        <button type="button">{children}</button>
      ),
    useTranslation: () => translation,
  };
});

vi.mock("../../src/providers/CommentsProvider", () => ({
  useComments: () => ({
    resolveComment: vi.fn(),
    removeComment: vi.fn(),
    usernameFieldPath: "name",
  }),
}));

vi.mock("../../src/api/queries/useCapabilitiesQuery", () => ({
  useCapabilities: () => ({ view: true, comment: false, resolve: false, moderate: false }),
}));

vi.mock("../../src/utils/comment/useIsCommentUnread", () => ({
  useIsCommentUnread: () => false,
}));

vi.mock("../../src/utils/comment/useObserveCommentRead", () => ({
  useObserveCommentRead: () => {},
}));

vi.mock("../../src/components/CommentItem/ToolsPanel", () => ({ ToolsPanel: () => null }));

vi.mock("../../src/components/CommentItem/StrikethoroughOverlay", () => ({
  StrikethoroughOverlay: () => null,
}));

const CREATED_AT = "2026-05-01T12:00:00.000Z";
const MINUTE_MS = 60_000;

const comment: Comment = {
  id: 1,
  text: "Shorten the intro",
  author: null,
  isResolved: false,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("CommentItem", () => {
  it("renders a local link alongside a mention with its label as text", () => {
    const text = "@(2) [<b>Open page</b>](/admin/pages?item=1&tab=2#top)";
    const mentions = [{ id: 1, user: { id: 2, name: "Editor" } }];
    render(<CommentItem comment={{ ...comment, text, mentions }} currentUserId={2} />);
    const link = screen.getByRole("link");
    expect(link.getAttribute("href")).toBe("/admin/pages?item=1&tab=2#top");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("data-style")).toBe("secondary");
    expect(link.getAttribute("data-size")).toBe("medium");
    expect(link.textContent).toBe("<b>Open page</b>");
    expect(link.querySelector("b")).toBeNull();
    expect(screen.getByText("@Editor")).toBeTruthy();
  });

  it.each([
    "https://example.test",
    "//example.test",
    "/\\example.test",
    "/%2fhost",
    ["javascript", "alert(1)"].join(":"),
    "/a\nb",
  ])("keeps %s as text", (url) => {
    const text = `[Open](${url})`;
    const { container } = render(<CommentItem comment={{ ...comment, text }} currentUserId={2} />);
    expect(screen.queryByRole("link")).toBeNull();
    expect(container.textContent).toContain(text);
  });
  it("counts the time since the comment as the minutes pass, without being drawn again by its parent", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(CREATED_AT).getTime());
    render(<CommentItem comment={comment} currentUserId={1} />);
    expect(screen.getByText("now")).toBeTruthy();

    act(() => {
      vi.advanceTimersByTime(5 * MINUTE_MS);
    });

    expect(screen.getByText("5 minutes ago")).toBeTruthy();
  });
});

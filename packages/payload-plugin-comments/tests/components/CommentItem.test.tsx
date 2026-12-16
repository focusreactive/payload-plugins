// @vitest-environment jsdom
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CommentItem } from "../../src/components/CommentItem";
import type { Comment } from "../../src/types";

vi.mock("@payloadcms/ui", () => {
  const translation = { t: (key: string) => key, i18n: { language: "en" } };
  return { useTranslation: () => translation };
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

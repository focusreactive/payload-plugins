import { act, render } from "@testing-library/react";
import { useEffect, useRef } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useCoalescedRouterRefresh } from "@/components/VisualEditingSession/useCoalescedRouterRefresh";

const preview = vi.hoisted(() => ({
  pendingRefreshes: [] as (() => void)[],
  savesAtOnce: 1,
  requestRefresh: () => {},
  routerRefresh: vi.fn(),
}));

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();

  function useControllableTransition() {
    const [isPending, setIsPending] = react.useState(false);
    const startTransition = (action: () => void) => {
      setIsPending(true);
      action();
      preview.pendingRefreshes.push(() => setIsPending(false));
    };

    return [isPending, startTransition] as const;
  }

  return { ...react, useTransition: useControllableTransition };
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: preview.routerRefresh }),
}));

function Saves() {
  const refresh = useCoalescedRouterRefresh();
  const hasSaved = useRef(false);
  useEffect(() => {
    preview.requestRefresh = refresh;
    if (hasSaved.current) return;
    hasSaved.current = true;
    for (let save = 0; save < preview.savesAtOnce; save += 1) refresh();
  }, [refresh]);
  return null;
}

function finishPendingRefresh() {
  act(() => preview.pendingRefreshes.shift()?.());
}

describe("the refresh of the page after a save", () => {
  beforeEach(() => {
    preview.routerRefresh.mockClear();
    preview.pendingRefreshes = [];
    preview.savesAtOnce = 1;
  });

  it("refreshes the route after a save", () => {
    render(<Saves />);

    expect(preview.routerRefresh).toHaveBeenCalledOnce();
  });

  it("coalesces a burst of saves into one route refresh", () => {
    preview.savesAtOnce = 3;
    render(<Saves />);

    expect(preview.routerRefresh).toHaveBeenCalledOnce();
  });

  it("refreshes once more after the pending refresh when saves arrive meanwhile", () => {
    render(<Saves />);
    act(() => {
      preview.requestRefresh();
      preview.requestRefresh();
    });
    const refreshesWhilePending = preview.routerRefresh.mock.calls.length;

    finishPendingRefresh();
    const refreshesAfterFirstSettles = preview.routerRefresh.mock.calls.length;
    finishPendingRefresh();

    expect(refreshesWhilePending).toBe(1);
    expect(refreshesAfterFirstSettles).toBe(2);
    expect(preview.routerRefresh).toHaveBeenCalledTimes(2);
  });
});

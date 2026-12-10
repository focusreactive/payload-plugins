// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useRefreshOnSignIn } from "../useRefreshOnSignIn.js";

type SignedIn = { id?: string } | null;

const auth = vi.hoisted(() => ({ user: null as SignedIn }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@payloadcms/ui", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const mount = (user: SignedIn) => {
  auth.user = user;
  const queryClient = new QueryClient();
  const view = renderHook(() => useRefreshOnSignIn(queryClient));
  return {
    queryClient,
    become: (next: SignedIn) => {
      auth.user = next;
      view.rerender();
    },
  };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("asking the server for the user's rights again after a sign-in", () => {
  it("does not refresh when the page loads with a user", () => {
    mount({ id: "7" });

    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("does not refresh when the page loads with nobody signed in", () => {
    mount(null);

    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("refreshes once when nobody becomes someone", () => {
    const session = mount(null);

    session.become({ id: "7" });

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes once when a user logs out and the same user logs in again", () => {
    const session = mount({ id: "7" });

    session.become(null);
    session.become({ id: "7" });

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("does not refresh for the same user in a new object, as a token refresh gives", () => {
    const session = mount({ id: "7" });

    session.become({ id: "7" });

    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("refreshes for a user object that carries no id, so no id is read", () => {
    const session = mount(null);

    session.become({});

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("never refreshes while nobody is signed in", () => {
    const session = mount(null);

    session.become(null);
    session.become(null);

    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("reads no id and does not use the owner key of the bulk selection", () => {
    const source = readFileSync(
      join(process.cwd(), "src/client/app/cache/useRefreshOnSignIn.ts"),
      "utf-8"
    );

    expect(source).not.toMatch(/\.id\b|ownerOf/u);
  });
});

describe("forgetting the previous user's document reads", () => {
  it("resets the document reads at a sign-out and leaves the other reads alone", () => {
    const session = mount({ id: "7" });
    session.queryClient.setQueryData(["translation", "document", "posts", "1"], { run: "seven" });
    session.queryClient.setQueryData(["translation", "list", "posts", "1"], { docs: [] });

    session.become(null);

    expect(
      session.queryClient.getQueryData(["translation", "document", "posts", "1"])
    ).toBeUndefined();
    expect(session.queryClient.getQueryData(["translation", "list", "posts", "1"])).toEqual({
      docs: [],
    });
  });
});

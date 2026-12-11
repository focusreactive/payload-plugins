// @vitest-environment jsdom
import { QueryClient } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { useRefreshOnSignIn } from "../useRefreshOnSignIn.js";

type SignedIn = { id?: string; collection?: string } | null;

const auth = vi.hoisted(() => ({ user: null as SignedIn }));
const router = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@payloadcms/ui", () => ({ useAuth: () => ({ user: auth.user }) }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const U7 = { id: "7", collection: "users" };
const U8 = { id: "8", collection: "users" };
const K7 = "users:7";
const K8 = "users:8";

const mount = (user: SignedIn, rightsFor: string | null) => {
  auth.user = user;
  const queryClient = new QueryClient();
  let current = rightsFor;
  const view = renderHook(
    ({ key }: { key: string | null }) => useRefreshOnSignIn(queryClient, key),
    { initialProps: { key: current } }
  );
  return {
    queryClient,
    become: (next: SignedIn) => {
      auth.user = next;
      view.rerender({ key: current });
    },
    serverNow: (key: string | null) => {
      current = key;
      view.rerender({ key });
    },
  };
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("asking the server for the rights again when they are not the signed-in user's", () => {
  it("refreshes once when the rights were computed for nobody and a user is signed in at mount", () => {
    mount(U7, null);

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes once when the rights are another user's and the client user changes", () => {
    const session = mount(U7, K7);

    session.become(U8);

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes once when nobody becomes a user and the rights are for nobody", () => {
    const session = mount(null, null);

    session.become(U7);

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("refreshes once at a sign-out while the rights are a user's, and resets the document reads", () => {
    const session = mount(U7, K7);
    session.queryClient.setQueryData(["translation", "document", "posts", "1"], { run: "seven" });

    session.become(null);

    expect(router.refresh).toHaveBeenCalledTimes(1);
    expect(
      session.queryClient.getQueryData(["translation", "document", "posts", "1"])
    ).toBeUndefined();
  });

  it("does not refresh when the page loads with the rights of the signed-in user", () => {
    mount(U7, K7);

    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("does not refresh when the page loads with nobody signed in and rights for nobody", () => {
    mount(null, null);

    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("does not refresh for the same user in a new object, as a token refresh gives", () => {
    const session = mount(U7, K7);

    session.become({ ...U7 });

    expect(router.refresh).not.toHaveBeenCalled();
  });

  it("does not refresh again once the server answers with the signed-in user's rights", () => {
    const session = mount(U7, null);

    session.serverNow(K7);

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("asks only once for a user the server keeps not recognising", () => {
    const session = mount(U7, null);

    session.become({ ...U7 });
    session.serverNow(null);
    session.become({ ...U7 });

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("asks once for a user while the server answers for other users each time", () => {
    const session = mount(U7, null);

    session.serverNow(K8);
    session.serverNow(null);

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("asks again after that user signs out and in again with the rights still for nobody", () => {
    const session = mount(U7, null);

    session.become(null);
    session.become(U7);

    expect(router.refresh).toHaveBeenCalledTimes(2);
  });

  it("asks once, not in a loop, for a user object that carries no id", () => {
    const session = mount({}, K7);

    session.become({});
    session.become({});

    expect(router.refresh).toHaveBeenCalledTimes(1);
  });

  it("never refreshes while nobody is signed in and the rights are for nobody", () => {
    const session = mount(null, null);

    session.become(null);
    session.become(null);

    expect(router.refresh).not.toHaveBeenCalled();
  });
});

describe("forgetting the previous user's document reads", () => {
  it("resets the document reads at a sign-out and leaves the other reads alone", () => {
    const session = mount(U7, K7);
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

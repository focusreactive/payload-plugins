// @vitest-environment jsdom
import { render } from "@testing-library/react";
import type { Payload } from "payload";
import { describe, expect, it, vi } from "vitest";

import type { TranslatorGate } from "../../../../types/TranslatorAccess.types.js";
import type { UserRights } from "../../../../types/wire/UserRights.types.js";
import { RouteCutOff } from "../../../../server/modules/plugin-config/RouteCutOff.js";
import {
  collaboratorsWith,
  payloadWith,
} from "../../../../server/shared/access/__tests__/panelDoubles.js";
import { useTranslateKitConfig } from "../../../shared/config/index.js";

vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock("@payloadcms/ui", () => ({
  useAuth: () => ({ user: null }),
  useConfig: () => ({ config: { routes: { api: "/api" } } }),
}));

const CacheProviderServer = (await import("../CacheProvider.server.js")).default;

const registered = [
  { method: "post", path: "/translator/enqueue" },
  { method: "delete", path: "/translator/cancel" },
  { method: "get", path: "/translator/list-state/:collection_slug" },
] as const;

type Gates = Partial<Record<keyof UserRights, TranslatorGate | undefined>>;

const sourceWith = () => ({
  basePath: "/translator",
  maxDocumentsPerRequest: 500,
  collections: {},
  globals: {},
  registered: [...registered],
  routeCutOff: new RouteCutOff(),
  rightGates: { translate: undefined, manageJobs: undefined },
  payload: payloadWith() as Payload,
});

async function configFor({
  cutOff = new RouteCutOff(),
  gates = {},
  user,
  scope,
}: {
  cutOff?: RouteCutOff;
  gates?: Gates;
  user?: unknown;
  scope?: ReturnType<typeof collaboratorsWith>["collaborators"]["scope"];
} = {}) {
  let seen: ReturnType<typeof useTranslateKitConfig> | undefined;
  const Probe = () => {
    seen = useTranslateKitConfig();
    return null;
  };
  const { collaborators } = collaboratorsWith({ user, scope });
  const element = await CacheProviderServer(
    {
      basePath: "/translator",
      maxDocumentsPerRequest: 500,
      collections: {},
      globals: {},
      registered: [...registered],
      routeCutOff: cutOff,
      rightGates: { translate: undefined, manageJobs: undefined, ...gates },
      payload: payloadWith() as Payload,
      children: <Probe />,
    },
    collaborators
  );
  render(element);
  if (!seen) throw new Error("the provider rendered no config");
  return seen;
}

describe("the server cache provider", () => {
  it("hands the client the abilities of the routes that registered, listState included", async () => {
    expect((await configFor()).abilities).toEqual({
      translate: true,
      cancel: true,
      runNow: false,
      staleness: false,
      translateField: false,
      listState: true,
    });
  });

  it("takes away the routes cut off at onInit, from the first render", async () => {
    const cutOff = new RouteCutOff();
    cutOff.record([{ method: "post", path: "/translator/enqueue" }]);

    expect((await configFor({ cutOff })).abilities).toMatchObject({
      translate: false,
      cancel: true,
    });
  });
});

describe("the rights the client is told about", () => {
  it("answers each flag from its own gate, for the signed-in user", async () => {
    const config = await configFor({
      gates: { translate: () => true, manageJobs: () => false },
    });

    expect(config.rights).toEqual({ translate: true, manageJobs: false });
  });

  it("reads a right with no gate as false", async () => {
    const config = await configFor({ gates: { translate: () => true, manageJobs: undefined } });

    expect(config.rights).toEqual({ translate: true, manageJobs: false });
  });

  it("reads every right as false when nobody is signed in, without asking a gate", async () => {
    const gate = vi.fn(() => true);

    const config = await configFor({ gates: { translate: gate, manageJobs: gate }, user: null });

    expect(config.rights).toEqual({ translate: false, manageJobs: false });
    expect(gate).not.toHaveBeenCalled();
  });

  it("asks a gate once however many places read it in one request", async () => {
    const gate = vi.fn(() => true);
    const { collaborators } = collaboratorsWith();
    const shared = { scope: collaborators.scope };

    await configFor({ gates: { translate: gate, manageJobs: gate }, scope: shared.scope });
    await configFor({ gates: { translate: gate, manageJobs: gate }, scope: shared.scope });

    expect(gate).toHaveBeenCalledTimes(1);
  });
});

describe("the identity the rights were computed for", () => {
  it("names the user the gates were asked for", async () => {
    const { collaborators } = collaboratorsWith();
    const element = await CacheProviderServer(sourceWith(), collaborators);

    expect(element.props.rightsFor).toBe("users:u1");
  });

  it("is null when nobody is signed in", async () => {
    const { collaborators } = collaboratorsWith({ user: null });
    const element = await CacheProviderServer(sourceWith(), collaborators);

    expect(element.props.rightsFor).toBeNull();
  });

  it("is null, and the page still renders, when the sign-in lookup fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { collaborators, authenticate } = collaboratorsWith();
    authenticate.mockRejectedValue(new Error("database down"));

    const element = await CacheProviderServer(sourceWith(), collaborators);

    expect(element.props.rightsFor).toBeNull();
  });
});

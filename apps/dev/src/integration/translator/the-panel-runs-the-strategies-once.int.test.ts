import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { CollectionConfig, Payload } from "payload";

import type { TranslatorGate } from "@focus-reactive/payload-plugin-translator";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import { livePanelCollaborators, newScope, renderGuardedProbe } from "./panelHarness";
import { buildTestCollections } from "./testCollections";

const current = vi.hoisted(() => ({ headers: new Headers({ "x-probe-user": "1" }) }));
vi.mock("next/headers", () => ({ headers: async () => current.headers }));

const { default: GuardedTarget } =
  (await import("@focus-reactive/payload-plugin-translator/client/shared/ui/GuardedTarget/GuardedTarget.server")) as {
    default: Parameters<typeof renderGuardedProbe>[1];
  };

const calls = { strategy: 0, collectionAccess: 0, gate: 0 };

const withCountingStrategy = (collections: CollectionConfig[]): CollectionConfig[] =>
  collections.map((collection) =>
    collection.slug === "users"
      ? {
          ...collection,
          auth: {
            strategies: [
              {
                name: "probe",
                authenticate: async ({ payload, headers }) => {
                  const id = headers.get("x-probe-user");
                  if (!id) return { user: null };
                  calls.strategy += 1;
                  const user = await payload.findByID({
                    collection: "users",
                    id,
                    depth: 0,
                    overrideAccess: true,
                  });
                  return { user: { ...user, collection: "users", _strategy: "probe" } };
                },
              },
            ],
          },
        }
      : {
          ...collection,
          access: {
            ...collection.access,
            read: () => {
              calls.collectionAccess += 1;
              return true;
            },
          },
        }
  );

let ctx: TestPayload;
let payload: Payload;

beforeAll(async () => {
  ctx = await bootTestPayload({
    collections: withCountingStrategy(buildTestCollections()),
    components: [],
  });
  payload = ctx.payload;
  await payload.create({
    collection: "users",
    data: { email: "probe@strategies.test", password: "pw123456" } as never,
    overrideAccess: true,
  });
});

afterAll(async () => {
  await ctx?.cleanup();
});

describe("one admin render costs the strategies one run", () => {
  it("makes one strategy run, one gate call and no host access call for a slot, 20 cells and a second slot", async () => {
    const gate: TranslatorGate = async () => {
      calls.gate += 1;
      await new Promise((resolve) => setTimeout(resolve, 10));
      return true;
    };
    Object.assign(calls, { strategy: 0, collectionAccess: 0, gate: 0 });
    const collaborators = livePanelCollaborators(newScope());

    const rendered = await Promise.all(
      Array.from({ length: 22 }, () =>
        renderGuardedProbe(payload, GuardedTarget, gate, collaborators)
      )
    );

    expect(rendered.every((element) => element !== null)).toBe(true);
    expect(calls).toEqual({ strategy: 1, collectionAccess: 0, gate: 1 });
  });

  it("makes a second run for a second render", async () => {
    Object.assign(calls, { strategy: 0, collectionAccess: 0, gate: 0 });
    const gate: TranslatorGate = () => true;

    await renderGuardedProbe(payload, GuardedTarget, gate, livePanelCollaborators(newScope()));
    await renderGuardedProbe(payload, GuardedTarget, gate, livePanelCollaborators(newScope()));

    expect(calls.strategy).toBe(2);
  });
});

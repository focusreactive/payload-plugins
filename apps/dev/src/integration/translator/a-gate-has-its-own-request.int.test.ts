import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Payload, PayloadRequest } from "payload";

import type { TranslatorGate } from "@focus-reactive/payload-plugin-translator";

import { bootTestPayload } from "./bootTestPayload";
import type { TestPayload } from "./bootTestPayload";
import {
  livePanelCollaborators,
  newScope,
  renderGuardedProbe,
  tokenOf,
  usersLoggingOneRowPerRequest,
} from "./panelHarness";
import { gateLogCollection } from "./testCollections";

const current = vi.hoisted(() => ({ headers: new Headers() }));
vi.mock("next/headers", () => ({ headers: async () => current.headers }));

const { default: GuardedTarget } =
  (await import("@focus-reactive/payload-plugin-translator/client/shared/ui/GuardedTarget/GuardedTarget.server")) as {
    default: Parameters<typeof renderGuardedProbe>[1];
  };

let ctx: TestPayload;
let payload: Payload;

beforeAll(async () => {
  ctx = await bootTestPayload({
    collections: [...usersLoggingOneRowPerRequest(), gateLogCollection],
    access: {
      translate: () => true,
      translateInBulk: () => true,
      publish: () => true,
      manageJobs: () => true,
    },
    components: [],
    fallback: true,
  });
  payload = ctx.payload;
  const { token } = await tokenOf(payload, "person@gates.test");
  current.headers = new Headers({ authorization: `JWT ${token}` });
});

afterAll(async () => {
  await ctx?.cleanup();
});

beforeEach(async () => {
  await payload.delete({ collection: "gate-log" as "users", where: { id: { exists: true } } });
});

const rowsOf = async (...gates: string[]): Promise<string[]> => {
  const { docs } = await payload.find({
    collection: "gate-log" as "users",
    limit: 100,
    depth: 0,
    where: { gate: { in: gates } },
  });
  return docs.map((doc) => (doc as unknown as { gate: string }).gate).sort();
};

const renderGate = async (gate: TranslatorGate, collaborators: unknown) => {
  await renderGuardedProbe(payload, GuardedTarget, gate, collaborators);
};

describe("one gate cannot disturb another through the request", () => {
  it("leaves no transaction, no locale and no context of its own on the next gate's request", async () => {
    const collaborators = livePanelCollaborators(newScope());
    const asked: { userBefore?: string; userAfter?: string; b?: Record<string, unknown> } = {};

    const gateA: TranslatorGate = async ({ req }) => {
      asked.userBefore = JSON.stringify(req.user);
      await req.payload.create({
        collection: "gate-log" as "users",
        data: { gate: "A", user: req.user?.id } as never,
        depth: 2,
        req,
      });
      return true;
    };
    const gateB: TranslatorGate = ({ req }) => {
      asked.userAfter = JSON.stringify(req.user);
      asked.b = {
        transactionID: req.transactionID,
        locale: req.locale,
        context: { ...req.context },
      };
      return true;
    };

    await renderGate(gateA, collaborators);
    await renderGate(gateB, collaborators);

    expect(asked.b).toEqual({ transactionID: undefined, locale: "en", context: {} });
    expect(asked.userAfter).toBe(asked.userBefore);
    expect(await rowsOf("A")).toEqual(["A"]);
  });

  it.each([
    ["first then second", false],
    ["second then first", true],
  ])("writes two rows for two gates under a context-guarded hook, %s", async (_order, reverse) => {
    const collaborators = livePanelCollaborators(newScope());
    const reading =
      (who: string): TranslatorGate =>
      async ({ req }) => {
        req.context.who = who;
        await req.payload.find({ collection: "users", depth: 0, req });
        return true;
      };
    const reads = [reading("first"), reading("second")];

    for (const gate of reverse ? [...reads].reverse() : reads) {
      await renderGate(gate, collaborators);
    }

    expect(await rowsOf("first", "second")).toEqual(["first", "second"]);
  });

  it("gives two gates writing at the same time their own request, context and transaction", async () => {
    const seen: PayloadRequest[] = [];
    const writer =
      (name: string): TranslatorGate =>
      async ({ req }) => {
        seen.push(req);
        await req.payload.create({
          collection: "gate-log" as "users",
          data: { gate: name } as never,
          req,
        });
        return true;
      };
    const first = writer("first");
    const second = writer("second");
    const collaborators = livePanelCollaborators(newScope());

    await Promise.all([
      renderGuardedProbe(payload, GuardedTarget, first, collaborators),
      renderGuardedProbe(payload, GuardedTarget, second, collaborators),
    ]);

    expect(seen).toHaveLength(2);
    expect(seen[0]).not.toBe(seen[1]);
    expect(seen[0]?.context).not.toBe(seen[1]?.context);
    expect(await rowsOf("first", "second")).toEqual(["first", "second"]);
  });
});

import {
  defineWorkflow,
  fireWorkflowAction,
  getWorkflowState,
  startWorkflow,
} from "@focus-reactive/payload-plugin-workflows";
import type { Payload, TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootWorkflowsPayload, type WorkflowsTestPayload } from "./bootWorkflowsPayload";

// The host's `rules.fire` judges the run as the write will find it: a write that lost a race
// decides again on the run it reloaded.

const holdable = defineWorkflow({
  name: "holdable",
  collections: ["pages"],
  initialStage: "review",
  fields: [{ name: "hold", type: "string" }],
  stages: [
    {
      name: "review",
      activities: [
        {
          name: "decide",
          actions: [
            { name: "hold", set: { hold: "yes" } },
            { name: "approve", status: "done" },
          ],
        },
      ],
      transitions: [{ name: "approved", to: "approved" }],
    },
    { name: "approved" },
  ],
});

let booted: WorkflowsTestPayload;
let payload: Payload;
let user: TypedUser;
let raceOnce: (() => Promise<unknown>) | undefined;
const seen: unknown[] = [];

beforeAll(async () => {
  booted = await bootWorkflowsPayload({
    workflows: [holdable],
    rules: {
      fire: async ({ action, run }) => {
        seen.push(run?.fields.hold ?? null);
        const race = raceOnce;
        raceOnce = undefined;
        await race?.();
        return !(action === "approve" && run?.fields.hold === "yes");
      },
    },
  });
  payload = booted.payload;
  const doc = await payload.create({
    collection: "users",
    data: { email: "fire@rules.test", password: "test-password-1" } as never,
    overrideAccess: true,
  });
  user = { ...doc, collection: "users" } as unknown as TypedUser;
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("rules.fire", () => {
  it("decides again on the run it reloaded after losing a race", async () => {
    const page = await payload.create({
      collection: "pages",
      data: { title: "Raced" } as never,
      draft: true,
      overrideAccess: true,
    });
    const run = await startWorkflow(payload, {
      workflow: "holdable",
      collection: "pages",
      id: page.id,
      user,
    });
    raceOnce = () =>
      fireWorkflowAction(payload, { instanceId: run.id as string, action: "hold", user });
    seen.length = 0;

    await expect(
      fireWorkflowAction(payload, { instanceId: run.id as string, action: "approve", user })
    ).rejects.toMatchObject({ code: "not-allowed" });

    expect(seen).toEqual([null, null, "yes"]);
    const state = await getWorkflowState(payload, { collection: "pages", id: page.id, user });
    expect(state.instances[0]?.status).toBe("active");
  });
});

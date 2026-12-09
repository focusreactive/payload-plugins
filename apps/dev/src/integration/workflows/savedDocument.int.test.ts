import {
  defineWorkflow,
  getWorkflowState,
  startWorkflow,
} from "@focus-reactive/payload-plugin-workflows";
import type { Payload, Plugin, TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bootWorkflowsPayload, type WorkflowsTestPayload } from "./bootWorkflowsPayload";

// A save is judged on the document as the plugin reads it, not on the copy Payload hands to the
// saver's hooks, which leaves out the fields that saver may not read.

const rolesOf = (user: unknown): string[] => (user as { roles?: string[] } | null)?.roles ?? [];

const unlessFlagged = defineWorkflow({
  name: "unless-flagged",
  collections: ["pages"],
  initialStage: "waiting",
  stages: [
    {
      name: "waiting",
      transitions: [{ name: "clear", to: "cleared", when: ({ doc }) => doc?.flagged !== true }],
    },
    { name: "cleared" },
  ],
});

const flagField: Plugin = (config) => ({
  ...config,
  collections: (config.collections ?? []).map((collection) =>
    collection.slug === "pages"
      ? {
          ...collection,
          fields: [
            ...collection.fields,
            {
              name: "flagged",
              type: "checkbox",
              access: { read: ({ req }) => !rolesOf(req.user).includes("no-flag") },
            },
          ],
        }
      : collection
  ),
});

let booted: WorkflowsTestPayload;
let payload: Payload;
let root: TypedUser;
let limited: TypedUser;

const createUser = async (email: string, roles: string[]) => {
  const doc = await payload.create({
    collection: "users",
    data: { email, password: "test-password-1", roles } as never,
    overrideAccess: true,
  });
  return { ...doc, collection: "users" } as unknown as TypedUser;
};

beforeAll(async () => {
  booted = await bootWorkflowsPayload({
    workflows: [unlessFlagged],
    plugins: [flagField],
  });
  payload = booted.payload;
  root = await createUser("root@test.local", ["editor"]);
  limited = await createUser("limited@test.local", ["editor", "no-flag"]);
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("saving a document with a run", () => {
  it("judges the run on the whole document when the saver cannot read a field", async () => {
    const page = await payload.create({
      collection: "pages",
      data: { title: "Flagged", flagged: true } as never,
      draft: true,
      overrideAccess: true,
    });
    await startWorkflow(payload, {
      workflow: "unless-flagged",
      collection: "pages",
      id: page.id,
      user: root,
    });

    await payload.update({
      collection: "pages",
      id: page.id,
      data: { title: "Flagged again" } as never,
      draft: true,
      overrideAccess: false,
      user: limited,
    });

    const state = await getWorkflowState(payload, {
      collection: "pages",
      id: page.id,
      user: root,
    });
    expect(state.instances.map((run) => run.stage.name)).toEqual(["waiting"]);
  });
});

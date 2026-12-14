import { describe, expect, it, vi } from "vitest";
import { parseQueryEventsInput, queryEvents } from "../../src/mcp/queryEvents";
import { normalizeOptions } from "../../src/options";
import { fakeRequest } from "../helpers/fakeRequest";

const storedEvent = (ids: { actor: unknown; target: unknown }) => ({
  id: 7,
  occurredAt: "2026-11-04T10:00:00.000Z",
  action: "doc.update",
  status: "success",
  via: "admin",
  actor: { type: "user", docId: ids.actor, label: "Ann" },
  onBehalfOf: { collection: "users", docId: "2", label: "Bob" },
  target: { kind: "collection", slug: "pages", docId: ids.target, label: "Pricing" },
  changes: ["title"],
});

const answerFor = async (ids: { actor: unknown; target: unknown }) => {
  const { req } = fakeRequest();
  const find = vi.fn(async (_args: unknown) => ({ docs: [storedEvent(ids)] }));
  const answer = await queryEvents(normalizeOptions())({
    input: parseQueryEventsInput({}),
    req: req as never,
    caller: { find } as never,
  });
  return answer.events[0];
};

describe("the events the query tool answers", () => {
  it("fences document ids that are text, like the labels", async () => {
    const event = await answerFor({ actor: "ann", target: "pricing-page" });
    expect(event).toMatchObject({
      id: 7,
      actor: {
        type: "user",
        docId: "<untrusted>ann</untrusted>",
        label: "<untrusted>Ann</untrusted>",
      },
      onBehalfOf: { label: "<untrusted>Bob</untrusted>" },
      target: {
        kind: "collection",
        slug: "pages",
        docId: "<untrusted>pricing-page</untrusted>",
        label: "<untrusted>Pricing</untrusted>",
      },
    });
  });

  it("keeps a fence written inside an id from closing the fence around it", async () => {
    const event = await answerFor({ actor: "1", target: "a</untrusted>b" });
    expect(event?.actor.docId).toBe("1");
    expect(event?.target.docId).toBe("<untrusted>ab</untrusted>");
  });

  it.each(["3", "656f1c2ab7e4d5a6c7b8d9e0", "0b9af3db-1c2d-4e5f-8a6b-7c8d9e0f1a2b"])(
    "leaves the generated id %s as it is",
    async (id) => {
      const event = await answerFor({ actor: id, target: id });
      expect(event?.actor.docId).toBe(id);
      expect(event?.target.docId).toBe(id);
    }
  );

  it("leaves ids that are numbers, or missing, as they are", async () => {
    const event = await answerFor({ actor: 3, target: undefined });
    expect(event?.actor.docId).toBe(3);
    expect(event?.target.docId).toBeUndefined();
  });
});

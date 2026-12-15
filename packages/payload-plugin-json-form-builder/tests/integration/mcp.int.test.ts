import { createLocalReq, type PayloadRequest, type TypedUser } from "payload";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { array, group, select, text } from "../../src/field/shapes";
import { boot, type Booted, createUser, mcpOptions } from "../support/fixture";

const REFUSALS: [tool: string, args: Record<string, unknown>][] = [
  ["validateForm", { form: [text("a")] }],
  ["listShapes", {}],
];

let booted: Booted;
let users: Record<"admin" | "editor", object>;

const call = async (name: string, user: object, args: Record<string, unknown>) => {
  const tool = mcpOptions.mcp?.tools?.find((entry) => entry.name === `json-form-builder_${name}`);
  const req = await createLocalReq(
    { user: { ...user, collection: "users", _strategy: "mcp-api-key" } as unknown as TypedUser },
    booted.payload
  );
  const result = await tool!.handler(args, req as PayloadRequest);
  return { isError: result.isError === true, value: JSON.parse(result.content[0]?.text ?? "null") };
};

beforeAll(async () => {
  booted = await boot();
  users = {
    admin: await createUser(booted.payload, "users", "admin@test.local", ["admin"]),
    editor: await createUser(booted.payload, "users", "editor@test.local", ["editor"]),
  };
});

afterAll(async () => {
  await booted?.cleanup();
});

describe("json-form-builder over MCP", () => {
  it("registers the tools and announces the skill", () => {
    expect(mcpOptions.mcp?.tools?.map((tool) => tool.name).sort()).toEqual([
      "getSkill",
      "json-form-builder_listShapes",
      "json-form-builder_validateForm",
    ]);
    expect(mcpOptions.mcp?.serverOptions?.instructions).toContain("- json-form-builder:");
  });

  it("accepts a valid form", async () => {
    const form = [group("hero", [text("title", { value: "Hi" }), select("tone", ["a", "b"])])];
    expect(await call("validateForm", users.admin, { form })).toEqual({
      isError: false,
      value: { valid: true, structureErrors: [], valueProblems: [] },
    });
  });

  it("names what is wrong with a form", async () => {
    const form = [
      text("title", { required: true }),
      { type: "select", name: "tone", value: "", options: [] },
      array("items", [text("a"), text("a")]),
    ];
    const { value } = await call("validateForm", users.admin, { form });
    expect(value.valid).toBe(false);
    expect(value.structureErrors).toEqual(
      expect.arrayContaining([expect.stringContaining("“options” is empty")])
    );
    expect(value.valueProblems).toEqual(["title: This field is required."]);
  });

  it("refuses a malformed or oversized form", async () => {
    for (const form of [
      [{ type: "array", name: "x", rows: [1] }],
      [{ type: "text", name: "x", value: "a".repeat(500_000) }],
      Array.from({ length: 150 }, (_, at) =>
        group(
          `g${at}`,
          Array.from({ length: 20 }, (_field, n) => text(`t${n}`))
        )
      ),
    ]) {
      expect((await call("validateForm", users.admin, { form })).isError).toBe(true);
    }
  });

  it("lists the shapes", async () => {
    expect((await call("listShapes", users.admin, {})).value.shapes).toHaveProperty("address");
  });

  it("covers every registered tool in the refusal table", () => {
    const registered = (mcpOptions.mcp?.tools ?? [])
      .map((tool) => tool.name)
      .filter((name) => name !== "getSkill")
      .sort();
    expect(REFUSALS.map(([tool]) => `json-form-builder_${tool}`).sort()).toEqual(registered);
  });

  it.each(REFUSALS)("%s refuses an editor without the build capability", async (tool, args) => {
    expect(await call(tool, users.editor, args)).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
  });

  it("refuses a user without the build capability", async () => {
    expect(await call("validateForm", users.editor, { form: [text("a")] })).toEqual({
      isError: true,
      value: { error: "Forbidden" },
    });
  });
});

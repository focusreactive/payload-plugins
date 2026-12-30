import { describe, it, expect, vi, afterEach } from "vitest";
import {
  buildInstructionsGlobal,
  buildEditorInstructionsNote,
  buildMainInstructionsNote,
  buildReviewerInstructionsNote,
  describeInjectedInstructions,
  INSTRUCTIONS_GLOBAL_SLUG,
  INSTRUCTION_SCOPES,
  loadInstructions,
  MAX_INSTRUCTION_CHARS,
  MAX_INSTRUCTIONS_TOTAL_CHARS,
} from "../src/agent/instructions.js";
import type { AgentInstruction } from "../src/types.js";
import { contentAgentPlugin } from "../src/plugin.js";

const brandVoice: AgentInstruction = {
  label: "Brand voice",
  scope: "writing",
  instruction: "Write in second person. Never use exclamation marks.",
};

const fakePayload = (instructions: any, opts: { throws?: boolean } = {}): any => ({
  findGlobal: vi.fn(async () => {
    if (opts.throws) throw new Error('relation "globals" does not exist');

    return { instructions };
  }),
});

afterEach(() => vi.restoreAllMocks());

describe("buildInstructionsGlobal", () => {
  it("registers a slug that cannot collide with a host global", () => {
    expect(buildInstructionsGlobal(true).slug).toBe(INSTRUCTIONS_GLOBAL_SLUG);
    expect(INSTRUCTIONS_GLOBAL_SLUG).toContain("content-agent");
  });

  it("offers exactly the scopes the code injects, so a scope cannot be picked that goes nowhere", () => {
    const array: any = buildInstructionsGlobal(true).fields[0];
    const scopeField = array.fields.find((f: any) => f.name === "scope");

    expect(scopeField.options.map((o: any) => o.value)).toEqual([...INSTRUCTION_SCOPES]);
  });

  it("caps the instruction field in the admin UI at the same limit the loader enforces", () => {
    const array: any = buildInstructionsGlobal(true).fields[0];
    const field = array.fields.find((f: any) => f.name === "instruction");

    expect(field.maxLength).toBe(MAX_INSTRUCTION_CHARS);
  });

  it("honours slug, admin group, access and versions overrides", () => {
    const access = { update: () => true };
    const global = buildInstructionsGlobal({
      slug: "ai-rules",
      adminGroup: "Settings",
      access,
      versions: false,
    });

    expect(global.slug).toBe("ai-rules");
    expect(global.admin?.group).toBe("Settings");
    expect(global.access).toBe(access);
    expect(global.versions).toBeUndefined();
  });
});

describe("plugin registration", () => {
  const base = { provider: "anthropic" as const, mcpApiKey: "k" };
  const apply = (instructions?: any) =>
    contentAgentPlugin({ ...base, ...(instructions === undefined ? {} : { instructions }) })({
      globals: [],
    } as any) as any;

  it("registers the global only when asked", () => {
    expect(apply(true).globals?.map((g: any) => g.slug)).toEqual([INSTRUCTIONS_GLOBAL_SLUG]);
    expect(apply(undefined).globals).toEqual([]);
    expect(apply(false).globals).toEqual([]);
  });

  it("registers NOTHING when the host provides its own source", () => {
    expect(apply({ source: async () => [] }).globals).toEqual([]);
  });

  it("keeps globals the host already had", () => {
    const config: any = { globals: [{ slug: "site-settings", fields: [] }] };
    const result: any = contentAgentPlugin({ ...base, instructions: true })(config);

    expect(result.globals?.map((g: any) => g.slug)).toEqual([
      "site-settings",
      INSTRUCTIONS_GLOBAL_SLUG,
    ]);
  });
});

const big = (label: string) => ({
  label,
  scope: "always",
  instruction: "x".repeat(MAX_INSTRUCTION_CHARS + 500),
});

describe("loadInstructions", () => {
  it("returns nothing when the option is off, without touching the database", async () => {
    const payload = fakePayload([brandVoice]);

    expect(await loadInstructions(payload, undefined)).toEqual({ instructions: [], losses: [] });
    expect(await loadInstructions(payload, false)).toEqual({ instructions: [], losses: [] });
    expect(payload.findGlobal).not.toHaveBeenCalled();
  });

  it("reads the global when enabled", async () => {
    const payload = fakePayload([brandVoice]);

    expect(await loadInstructions(payload, true)).toEqual({
      instructions: [brandVoice],
      losses: [],
    });
    expect(payload.findGlobal).toHaveBeenCalledWith(
      expect.objectContaining({ slug: INSTRUCTIONS_GLOBAL_SLUG })
    );
  });

  it("uses a host-provided source instead of the global, and reads no global at all", async () => {
    const payload = fakePayload([{ ...brandVoice, label: "from global" }]);
    const { instructions } = await loadInstructions(payload, {
      source: async () => [{ label: "from host", scope: "writing", instruction: "Host rule." }],
    });

    expect(instructions[0].label).toBe("from host");
    expect(payload.findGlobal).not.toHaveBeenCalled();
  });

  it("never throws when the global cannot be read", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    const loaded = await loadInstructions(fakePayload(null, { throws: true }), true);

    expect(loaded.instructions).toEqual([]);
    expect(loaded.losses).toHaveLength(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("continuing without them"));
    warn.mockRestore();
  });

  it("drops disabled, blank and malformed blocks", async () => {
    const result = await loadInstructions(
      fakePayload([
        { ...brandVoice, enabled: false },
        { label: "Blank", scope: "writing", instruction: "   " },
        { label: "No text", scope: "writing" },
        null,
        brandVoice,
      ]),
      true
    );

    expect(result).toEqual({ instructions: [brandVoice], losses: [] });
  });

  it("falls back to `always` for an unknown scope rather than silently discarding the rule", async () => {
    const { instructions } = await loadInstructions(
      fakePayload([{ label: "Legacy", scope: "seo-stuff", instruction: "Keep titles short." }]),
      true
    );

    expect(instructions[0].scope).toBe("always");
  });

  it("truncates an over-long block and stops at the total budget, warning about what was skipped", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const many = Array.from({ length: 10 }, (_, i) => big(`Block ${i}`));
    const { instructions, losses } = await loadInstructions(fakePayload(many), true);
    const total = instructions.reduce((n, i) => n + i.instruction.length, 0);

    expect(instructions.every((i) => i.instruction.length <= MAX_INSTRUCTION_CHARS)).toBe(true);
    expect(total).toBeLessThanOrEqual(MAX_INSTRUCTIONS_TOTAL_CHARS);
    expect(instructions.length).toBeLessThan(many.length);
    for (const { label } of many) expect(losses.join("\n")).toContain(`"${label}"`);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("is left out"));
    warn.mockRestore();
  });
});

const glossary: AgentInstruction = {
  label: "Glossary",
  scope: "always",
  instruction: "A term: its meaning.",
};
const checklist: AgentInstruction = {
  label: "Checklist",
  scope: "review",
  instruction: "Every CTA needs a link.",
};
const terms: AgentInstruction = {
  label: "Terms",
  scope: "translation",
  instruction: "Keep the product names.",
};

describe("the instructions of the sub-agents", () => {
  it("are empty when no block is for them", () => {
    expect(buildEditorInstructionsNote([checklist])).toBe("");
    expect(buildReviewerInstructionsNote([brandVoice])).toBe("");
  });

  it("give the editor the blocks for writing, with the label as a heading", () => {
    const note = buildEditorInstructionsNote([glossary, brandVoice, checklist]);

    expect(note).toContain("## Glossary");
    expect(note).toContain("## Brand voice\nWrite in second person. Never use exclamation marks.");
    expect(note).not.toContain("Checklist");
    expect(note).not.toContain("asks for a translation");
  });

  it("give the editor the blocks for a translation, below the condition", () => {
    const note = buildEditorInstructionsNote([terms, brandVoice]);

    expect(note.indexOf("## Brand voice")).toBeLessThan(note.indexOf("asks for a translation"));
    expect(note.indexOf("asks for a translation")).toBeLessThan(note.indexOf("## Terms"));
  });

  it("give the reviewer its own blocks, the ones for every request and the ones for a translation", () => {
    const note = buildReviewerInstructionsNote([glossary, brandVoice, checklist, terms]);

    expect(note).toContain("## Glossary");
    expect(note).toContain("## Checklist");
    expect(note.indexOf("asks for a translation")).toBeLessThan(note.indexOf("## Terms"));
    expect(note).not.toContain("Brand voice");
  });

  it.each([
    ["editor", buildEditorInstructionsNote([glossary, brandVoice, terms])],
    ["reviewer", buildReviewerInstructionsNote([glossary, checklist])],
    ["main agent", buildMainInstructionsNote({ instructions: [brandVoice, terms], losses: [] })],
  ])("state one time that they cannot widen what the %s may do", (_role, note) => {
    expect(note.match(/cannot widen what you are permitted to do/gu)).toHaveLength(1);
    expect(note).toContain("writes follow the drafts and confirmation rules above");
    expect(note).toMatch(/tell the user about the conflict/u);
  });
});

describe("describeInjectedInstructions", () => {
  it("names the blocks per scope for the log, and is empty when none apply", () => {
    expect(describeInjectedInstructions([brandVoice], "writing")).toBe("writing: Brand voice");
    expect(describeInjectedInstructions([brandVoice], "review")).toBe("");
  });
});

describe("instruction length bounds", () => {
  it("fits a real editorial brief, not just a rule of thumb", () => {
    expect(MAX_INSTRUCTION_CHARS).toBeGreaterThanOrEqual(16_000);
    expect(MAX_INSTRUCTIONS_TOTAL_CHARS).toBeGreaterThanOrEqual(MAX_INSTRUCTION_CHARS * 2);
  });

  it("still bounds the total: an `always` block rides the cached prefix on every turn", () => {
    expect(MAX_INSTRUCTIONS_TOTAL_CHARS).toBeLessThanOrEqual(60_000);
  });
});

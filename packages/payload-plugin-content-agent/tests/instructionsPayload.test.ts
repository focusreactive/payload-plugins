// The editable instructions on a real Payload: saved in the admin, read by the chat of each person.
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { INSTRUCTIONS_GLOBAL_SLUG } from "../src/agent/instructions.js";
import { ADMIN_URL, startSite, type Site } from "./realPayload/site.js";

describe.skipIf(!ADMIN_URL)("the editable instructions on a real site", () => {
  let site: Site;

  beforeAll(async () => {
    vi.spyOn(console, "log").mockImplementation(() => undefined);
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    site = await startSite({
      plugin: {
        instructions: {
          access: {
            read: ({ req }) => req.user?.role === "admin",
            update: ({ req }) => req.user?.role === "admin",
          },
        },
      },
    });
  }, 120_000);

  afterAll(async () => {
    await site?.close();
    vi.restoreAllMocks();
  });

  it("a writing block that an admin saves is in the next chat of an editor", async () => {
    const admin = await site.person("admin");
    const editor = await site.person("editor");
    const before = await site.chat(editor, []);
    const saved = await site.post(admin, `/globals/${INSTRUCTIONS_GLOBAL_SLUG}`, {
      instructions: [
        { label: "Brand voice", scope: "writing", instruction: "RULE-WRITING" },
        { label: "Parked", scope: "writing", instruction: "RULE-PARKED", enabled: false },
      ],
    });
    const after = await site.chat(editor, []);

    expect(before.sent).not.toContain("RULE-WRITING");
    expect(saved.status).toBe(200);
    expect(after.status).toBe(200);
    expect(after.sent).toContain("RULE-WRITING");
    expect(after.sent).not.toContain("RULE-PARKED");
  });
});

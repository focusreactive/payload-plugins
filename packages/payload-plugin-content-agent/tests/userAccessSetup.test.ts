// The ways to add the plugins to a site: each one runs the chat as the person who chats.
import { afterEach, describe, expect, it, vi } from "vitest";
import { ADMIN_URL, startSite } from "./realPayload/site.js";
import type { Person, Site, SiteOptions } from "./realPayload/site.js";

describe.skipIf(!ADMIN_URL)("the setup of the MCP plugin", { timeout: 60_000 }, () => {
  let site: Site | undefined;

  const start = async (options: SiteOptions) => {
    site = await startSite(options);

    return site;
  };

  afterEach(async () => {
    vi.restoreAllMocks();
    await site?.close();
    site = undefined;
  }, 30_000);

  /** A hook of the site refuses a new price from an editor: Payload has to see the person. */
  const setPrice = async (on: Site, who: Person) => {
    const { id } = await on.add("products", { title: "Lamp", price: 10, tier: "basic" });
    const turn = await on.edit(who, { collection: "products", id }, { price: 1 });

    return { turn, price: (await on.stored("products", id)).price };
  };

  const expectPerson = async (on: Site) => {
    const refused = await setPrice(on, await on.person("editor"));

    expect(refused.price).toBe(10);
    expect(JSON.stringify(refused.turn.results)).toContain("Only an admin changes the price.");
    expect((await setPrice(on, await on.person("admin"))).price).toBe(1);
  };

  it.each(["wrapped", "plain", "old"] as const)("runs as the person: %s", async (setup) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

    await expectPerson(await start({ setup }));
    const warned = warn.mock.calls.some(([line]) => String(line).includes("withContentAgent"));

    expect(warned).toBe(setup === "old");
  });

  it.each(["wrapped", "plain"] as const)("runs as the person with mcpOnly: %s", async (setup) => {
    const on = await start({ setup, plugin: { mcpOnly: true } });

    await expectPerson(on);
    const secret = await on.add("secrets", { title: "The plan" });
    const { results, sent } = await on.chat(await on.person("editor"), [
      ["readDocument", { collection: "secrets", id: secret.id }],
    ]);

    expect(sent.replaceAll("→ secrets", "")).not.toContain("secrets");
    expect(JSON.stringify(results)).not.toContain("The plan");
  });

  // The tools of `@payloadcms/plugin-mcp` before 3.95 take no `id` in a row, the newer ones do.
  it.each(["admin", "editor"] as const)("ends a row edit by the %s with mcpOnly", async (role) => {
    const on = await start({ plugin: { mcpOnly: true } });
    const { id, rows } = await on.add("reports", {
      title: "R",
      rows: [{ label: "old", code: "c" }],
    });
    const target = { collection: "reports", id };
    const who = await on.person(role);
    const turns = [
      await on.edit(who, target, { [`rows[${rows[0].id}].label`]: "new" }),
      await on.chat(who, [
        ["updateDocument", { ...target, data: { rows: [{ id: rows[0].id, label: "new" }] } }],
      ]),
    ];
    const [row] = (await on.stored("reports", id)).rows;
    const answers = turns.map(({ results }) => JSON.stringify(results));

    expect(row).toMatchObject({ id: rows[0].id, code: "c" });
    if (row.label === "old") for (const answer of answers) expect(answer).toContain("3.95");
    else expect(answers[0]).not.toContain("3.95");
  });

  it("ends an edit that empties a select with mcpOnly", async () => {
    const on = await start({ plugin: { mcpOnly: true } });
    const { id } = await on.add("reports", { title: "R", mood: "calm" });
    const target = { collection: "reports", id };
    const who = await on.person("editor");
    const { results } = await on.edit(who, target, { mood: null });

    expect(JSON.stringify(results)).toContain("takes no empty value");
    expect((await on.stored("reports", id)).mood).toBe("calm");
    await on.edit(who, target, { mood: "loud" });
    expect((await on.stored("reports", id)).mood).toBe("loud");
  });

  it("answers with the fix when mcpOnly has no safe way", async () => {
    const on = await start({ setup: "old", plugin: { mcpOnly: true } });
    const { status, out } = await on.chat(await on.person("admin"), []);

    expect(status).toBe(503);
    expect(out).toContain("withContentAgent");
  });

  it("gives the tools of the site the person, and offers them by mcpToolAccess", async () => {
    const seen: unknown[] = [];
    const tool = (name: string) => ({
      name,
      description: name,
      parameters: {},
      handler: (_args: unknown, req: { user?: { email?: string } }) => {
        seen.push(req.user?.email);

        return { content: [{ type: "text", text: "sent" }] };
      },
    });
    const on = await start({
      mcpTools: [tool("sendNews"), tool("countNews")],
      plugin: {
        mcpToolAccess: ({ req, toolName }: any) =>
          toolName === "countNews" || req.user.role === "admin" || "maybe",
      } as never,
    });
    const editor = await on.person("editor");
    const { tools } = await on.chat(editor, [["countNews", {}]]);

    expect(tools).toContain("countNews");
    expect(tools).not.toContain("sendNews");
    expect(seen).toEqual([editor.user.email]);
    expect((await on.chat(await on.person("admin"), [])).tools).toContain("sendNews");
  });
});

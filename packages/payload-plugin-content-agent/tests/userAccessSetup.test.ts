// The ways to add the plugins to a site: each one runs the chat as the person who chats.
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AuthStrategy } from "payload";
import { imageBody } from "./realPayload/schema.js";
import { ADMIN_URL, frameworkHeaders, startSite } from "./realPayload/site.js";
import type { Person, Site, SiteOptions } from "./realPayload/site.js";

const PIXEL = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);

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

  it.each(["admin", "editor"] as const)("saves a row edit by the %s with mcpOnly", async (role) => {
    const on = await start({ plugin: { mcpOnly: true } });
    const { id, rows } = await on.add("reports", {
      title: "R",
      rows: [{ label: "old", code: "c" }],
    });
    const { results } = await on.edit(
      await on.person(role),
      { collection: "reports", id },
      { [`rows[${rows[0].id}].label`]: "new" }
    );

    expect(results[0].error).toBeUndefined();
    expect((await on.stored("reports", id)).rows).toMatchObject([
      { id: rows[0].id, label: "new", code: "c" },
    ]);
  });

  it.each(["admin", "editor"] as const)(
    "saves a text with an image by the %s with mcpOnly",
    async (role) => {
      const on = await start({ plugin: { mcpOnly: true } });
      const image = await on.payload.create({
        collection: "media",
        data: { alt: "a" },
        file: { data: PIXEL, name: `${role}.png`, mimetype: "image/png", size: PIXEL.length },
      });
      const { id } = await on.add("products", { title: "P", body: imageBody("one two", image.id) });
      const { results } = await on.chat(await on.person(role), [
        [
          "findReplaceContent",
          { collection: "products", ids: [id], find: "two", replace: "three" },
        ],
      ]);

      expect(results[0]).toMatchObject({ errors: 0 });
      const { body } = await on.stored("products", id);

      expect(JSON.stringify(body)).toContain("one three");
      expect(body.root.children[1]).toMatchObject({ type: "upload", value: image.id });
    }
  );

  describe("an endpoint that does not run the call as the person", () => {
    const dropsMark = (headers: Record<string, unknown>) => {
      for (const name of Object.keys(headers))
        if (name.startsWith("x-content-agent-")) delete headers[name];
    };

    it.each([
      ["a proxy drops the headers of the chat", { proxy: dropsMark }],
      ["the site replaces overrideAuth", { setup: "replaced" }],
    ] as Array<[string, SiteOptions]>)("stops the chat: %s", async (_name, options) => {
      vi.spyOn(console, "error").mockImplementation(() => {});
      const on = await start(options);
      const product = await on.add("products", { title: "T", flags: ["late payer"] });
      const { status, out, sent } = await on.chat(await on.person("editor"), [
        ["readDocument", { collection: "products", id: product.id }],
      ]);

      expect(status).toBe(503);
      expect(out).toContain("does not say that it runs the calls of the chat as the person");
      expect(out + sent).not.toContain("late payer");
    });
  });

  describe("a login strategy of the site", () => {
    const byCookie =
      (headersOf: (args: any) => Headers): AuthStrategy["authenticate"] =>
      async (args) => {
        const email = /sid=([^;]+)/u.exec(headersOf(args).get("cookie") ?? "")?.[1];

        if (!email) return { user: null };
        const { docs } = await args.payload.find({
          collection: "users",
          where: { email: { equals: email } },
        });

        return { user: docs[0] ? ({ ...docs[0], collection: "users" } as never) : null };
      };

    it.each([
      ["the framework", () => frameworkHeaders()],
      ["its request argument", ({ req }: any) => req.headers],
      ["its headers argument", ({ headers }: any) => headers],
    ] as Array<[string, (args: any) => Headers]>)(
      "can read the cookie from %s",
      async (_name, headersOf) => {
        const on = await start({ strategy: { name: "own", authenticate: byCookie(headersOf) } });
        const cookieOf = (who: Person) => ({
          ...who,
          headers: { Cookie: `sid=${who.user.email}` } as Record<string, string>,
        });

        await expectPerson({
          ...on,
          person: async (role) => cookieOf(await on.person(role)),
        });
      }
    );

    it("can read the authorization from its request argument", async () => {
      const authenticate: AuthStrategy["authenticate"] = async ({ req, payload }) => {
        const email = /^Own (.+)$/u.exec(req?.headers.get("authorization") ?? "")?.[1];

        if (!email) return { user: null };
        const { docs } = await payload.find({
          collection: "users",
          where: { email: { equals: email } },
        });

        return { user: docs[0] ? ({ ...docs[0], collection: "users" } as never) : null };
      };

      const on = await start({ strategy: { name: "own", authenticate } });
      const editor = await on.person("editor");
      const { status, sent } = await on.chat(
        { ...editor, headers: { Authorization: `Own ${editor.user.email}` } },
        []
      );

      expect(status).toBe(200);
      expect(sent).toContain("What This Person May Do");
    });

    it("tells the person when the endpoint does not take their login", async () => {
      vi.spyOn(console, "error").mockImplementation(() => {});

      // The chat gets the login, and the call to the endpoint does not.
      const dropsLogin = (headers: Record<string, unknown>) => {
        delete headers["x-content-agent-person-authorization"];
      };

      const on = await start({ proxy: dropsLogin });
      const { status, out } = await on.chat(await on.person("admin"), []);

      expect(status).toBe(503);
      expect(out).toContain("not the login of the person");
    });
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

  it.each(["wrapped", "old"] as const)("reads an account without its logins: %s", async (setup) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const on = await start({ setup });
    const editor = await on.person("editor");
    const { sessions } = await on.stored("users", editor.id);
    const { results } = await on.chat(editor, [
      ["readDocument", { collection: "users", id: editor.id }],
      ["readDocument", { collection: "users", id: editor.id, path: "sessions" }],
      ["listDocuments", { collection: "users", fields: ["name", "sessions"] }],
    ]);

    expect(sessions).toHaveLength(1);
    expect(JSON.stringify(results[0])).toContain(editor.user.email);
    expect(JSON.stringify(results)).not.toContain(sessions[0].id);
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

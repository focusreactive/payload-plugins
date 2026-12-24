import { describe, expect, it } from "vitest";
import { resolveActor } from "../../src/core/resolveActor";

const headers = (referer?: string) => new Headers(referer ? { referer } : {});

describe("resolveActor", () => {
  it("explicit context actor wins and agents act on behalf of req.user", () => {
    const r = resolveActor(
      {
        context: { auditActor: { type: "agent", agent: { keyId: "k1", model: "m" } } },
        user: { id: 5, collection: "users", email: "a@example.com" },
        payloadAPI: "MCP",
        headers: headers(),
      },
      undefined
    );
    expect(r.actor).toEqual({ type: "agent", source: "context" });
    expect(r.onBehalfOf).toEqual({ collection: "users", docId: "5", label: "a@example.com" });
    expect(r.agent).toEqual({ keyId: "k1", model: "m" });
    expect(r.via).toBe("mcp");
  });

  it("uses the ALS scope when context is empty", () => {
    const r = resolveActor(
      { context: {}, user: null, payloadAPI: "local", headers: headers() },
      { type: "system", label: "importer" }
    );
    expect(r.actor).toEqual({ type: "system", label: "importer", source: "als" });
    expect(r.via).toBe("local");
  });

  it("detects MCP agents without explicit metadata", () => {
    const r = resolveActor(
      {
        context: {},
        user: { id: 1, collection: "users", email: "o@example.com", _strategy: "mcp-api-key" },
        payloadAPI: "MCP",
        headers: headers(),
      },
      undefined
    );
    expect(r.actor.type).toBe("agent");
    expect(r.actor.source).toBe("auth");
    expect(r.onBehalfOf?.docId).toBe("1");
    expect(r.via).toBe("mcp");
  });

  it("detects API key users", () => {
    const r = resolveActor(
      {
        context: {},
        user: { id: "k9", collection: "integrations", name: "CI", _strategy: "api-key" },
        payloadAPI: "REST",
        headers: headers(),
      },
      undefined
    );
    expect(r.actor).toEqual({
      type: "api_key",
      docId: "k9",
      collection: "integrations",
      label: "CI",
      source: "auth",
    });
    expect(r.via).toBe("rest");
  });

  it("puts a signed-in user of the admin collection on the admin channel", () => {
    const r = resolveActor(
      {
        context: {},
        user: { id: 2, collection: "users", email: "e@example.com", _strategy: "local-jwt" },
        payloadAPI: "REST",
        headers: headers(),
      },
      undefined
    );
    expect(r.actor).toEqual({
      type: "user",
      docId: "2",
      collection: "users",
      label: "e@example.com",
      source: "auth",
    });
    expect(r.via).toBe("admin");
  });

  it("local API without a user is system, HTTP without a user is anonymous", () => {
    expect(
      resolveActor({ context: {}, user: null, payloadAPI: "local", headers: headers() }, undefined)
        .actor
    ).toEqual({ type: "system", source: "inferred" });
    expect(
      resolveActor({ context: {}, user: null, payloadAPI: "REST", headers: headers() }, undefined)
        .actor
    ).toEqual({ type: "anonymous", source: "inferred" });
  });

  it("fills onBehalfOf from req.user for any explicit actor type", () => {
    const user = { id: 5, collection: "users", email: "a@example.com" };
    const fromContext = resolveActor(
      { context: { auditActor: { type: "agent" } }, user, payloadAPI: "local", headers: headers() },
      undefined
    );
    expect(fromContext.onBehalfOf).toEqual({
      collection: "users",
      docId: "5",
      label: "a@example.com",
    });
    const fromScope = resolveActor(
      { context: {}, user, payloadAPI: "local", headers: headers() },
      { type: "system" }
    );
    expect(fromScope.onBehalfOf).toEqual({
      collection: "users",
      docId: "5",
      label: "a@example.com",
    });
    const given = resolveActor(
      { context: {}, user, payloadAPI: "local", headers: headers() },
      { type: "agent", onBehalfOf: { docId: "x" } }
    );
    expect(given.onBehalfOf).toEqual({ docId: "x" });
  });

  it("ignores an explicit actor with an unknown type", () => {
    const user = { id: 2, collection: "users", email: "e@example.com" };
    const fromContext = resolveActor(
      { context: { auditActor: { type: "robot" } }, user, payloadAPI: "REST", headers: headers() },
      undefined
    );
    expect(fromContext.actor).toMatchObject({ type: "user", docId: "2", source: "auth" });
    const fromScope = resolveActor(
      { context: {}, user: null, payloadAPI: "local", headers: headers() },
      { type: "bogus" } as never
    );
    expect(fromScope.actor).toEqual({ type: "system", source: "inferred" });
  });

  it("takes the channel from how the caller signed in, never from the Referer header", () => {
    const panelReferer = headers("https://site.io/admin/collections/posts/1");
    const via = (user: Record<string, unknown> | null, adminUser?: string) =>
      resolveActor(
        {
          context: {},
          user,
          payloadAPI: "REST",
          headers: panelReferer,
          payload: adminUser ? { config: { admin: { user: adminUser } } } : undefined,
        },
        undefined
      ).via;
    expect(via(null)).toBe("rest");
    expect(via({ id: 2, collection: "customers", _strategy: "local-jwt" })).toBe("rest");
    expect(via({ id: 2, collection: "users", _strategy: "api-key" })).toBe("rest");
    expect(via({ id: 2, collection: "users", _strategy: "local-jwt" })).toBe("admin");
    expect(via({ id: 2, collection: "staff", _strategy: "local-jwt" }, "staff")).toBe("admin");
    expect(via({ id: 2, collection: "users", _strategy: "local-jwt" }, "staff")).toBe("rest");
  });

  it("puts a panel user who sends a token in the Authorization header on the REST channel", () => {
    const r = resolveActor(
      {
        context: {},
        user: { id: 2, collection: "users", _strategy: "local-jwt" },
        payloadAPI: "REST",
        headers: new Headers({ authorization: "JWT token" }),
      },
      undefined
    );
    expect(r.via).toBe("rest");
  });

  it("stores the explicit actor docId as a string", () => {
    const req = { context: {}, payloadAPI: "local", headers: headers() };
    expect(resolveActor(req, { type: "agent", docId: 5 }).actor).toEqual({
      type: "agent",
      docId: "5",
      source: "als",
    });
  });
});

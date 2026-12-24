import { AuthenticationError, LockedAuth, ValidationError } from "payload";
import { afterEach, describe, expect, it, vi } from "vitest";
import { buildFailedLoginHook } from "../../src/hooks/failedLoginHook";
import { normalizeOptions } from "../../src/options";
import { guardedConfig } from "../helpers/fakeRequest";

vi.mock("payload", async (importOriginal) => ({
  ...(await importOriginal<typeof import("payload")>()),
  createLocalReq: async (_options: unknown, payload: unknown) => ({ context: {}, payload }),
}));

const fakePayload = (create: unknown, extra: Record<string, unknown> = {}) => ({
  db: { create },
  secret: "payload-secret",
  config: guardedConfig(),
  ...extra,
});

const withMinifiedName = <E extends Error>(error: E): E => Object.assign(error, { name: "Q" });

const setup = (error: Error, url = "https://example.com/api/users/login") => {
  const create = vi.fn().mockResolvedValue({});
  const req = {
    context: {},
    user: null,
    payloadAPI: "REST",
    headers: new Headers(),
    url,
    data: { email: "who@example.com", password: "hunter2-password" },
    payload: fakePayload(create),
  };
  return { create, args: { error, req, collection: { slug: "users" }, context: {} } };
};

describe("failed login hook", () => {
  const hook = buildFailedLoginHook(normalizeOptions());

  it("never throws when the failed login event cannot be built", async () => {
    const { create, args } = setup(new AuthenticationError());
    const error = vi.fn();
    Object.assign(args.req.payload, { logger: { error } });
    Object.defineProperty(args.req, "data", {
      get() {
        throw new Error("unreadable body");
      },
    });
    await expect(hook(args as never)).resolves.toBeUndefined();
    expect(create).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledTimes(1);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const recorded = async (error: Error, data: Record<string, unknown>) => {
    const { create, args } = setup(error);
    args.req.data = data as typeof args.req.data;
    await hook(args as never);
    return create.mock.calls[0]?.[0].data;
  };

  it("records invalid credentials outside the transaction, with neither the identifier nor the password", async () => {
    const { create, args } = setup(new AuthenticationError());
    await hook(args as never);
    const call = create.mock.calls[0]?.[0];
    expect(call.req.transactionID).toBeUndefined();
    expect(call.data).toMatchObject({
      action: "auth.login_failed",
      status: "failure",
      actor: { type: "anonymous" },
      target: { kind: "auth", slug: "users" },
      metadata: {
        reason: "invalid_credentials",
        identifierHash: expect.stringMatching(/^[0-9a-f]{32}$/u),
      },
    });
    expect(call.data.actor).not.toHaveProperty("label");
    expect(JSON.stringify(call.data)).not.toContain("who@example.com");
    expect(JSON.stringify(call.data)).not.toContain("hunter2-password");
  });

  it("stores a password typed into the identifier field only as a keyed hash", async () => {
    const data = await recorded(new AuthenticationError(), { email: "hunter2-password" });
    expect(JSON.stringify(data)).not.toContain("hunter2-password");
    expect(data.metadata.identifierHash).toMatch(/^[0-9a-f]{32}$/u);
  });

  it("gives the same identifier the same hash, whatever its case, and another identifier another", async () => {
    const first = await recorded(new AuthenticationError(), { email: "Who@Example.com " });
    const again = await recorded(new AuthenticationError(), { email: "who@example.com" });
    const other = await recorded(new AuthenticationError(), { email: "other@example.com" });
    expect(first.metadata.identifierHash).toBe(again.metadata.identifierHash);
    expect(other.metadata.identifierHash).not.toBe(first.metadata.identifierHash);
  });

  it("records the failure without a hash when no identifier was sent", async () => {
    const data = await recorded(new AuthenticationError(), { password: "hunter2-password" });
    expect(data.metadata).toEqual({ reason: "invalid_credentials" });
  });

  it("records at most 30 failed logins a minute and counts the ones it left out", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-01T10:00:00.000Z") });
    const create = vi.fn().mockResolvedValue({});
    const payload = fakePayload(create);
    const attempt = () =>
      hook({
        ...setup(new AuthenticationError()).args,
        req: { ...setup(new AuthenticationError()).args.req, payload },
      } as never);
    for (let i = 0; i < 100; i += 1) await attempt();
    expect(create).toHaveBeenCalledTimes(30);
    vi.setSystemTime(new Date("2026-12-01T10:01:00.000Z"));
    await attempt();
    expect(create).toHaveBeenCalledTimes(31);
    expect(create.mock.calls[30]?.[0].data.metadata).toMatchObject({ notRecordedBefore: 70 });
    await attempt();
    expect(create.mock.calls[31]?.[0].data.metadata).not.toHaveProperty("notRecordedBefore");
  });

  it("still records the repeated attempts on one account after a flood of other identifiers", async () => {
    vi.useFakeTimers({ now: new Date("2026-12-01T10:00:00.000Z") });
    const create = vi.fn().mockResolvedValue({});
    const payload = fakePayload(create);
    const attempt = (email: string) =>
      hook({
        ...setup(new AuthenticationError()).args,
        req: { ...setup(new AuthenticationError()).args.req, data: { email }, payload },
      } as never);
    for (let i = 0; i < 200; i += 1) await attempt(`noise-${i}@example.com`);
    expect(create).toHaveBeenCalledTimes(20);
    for (let i = 0; i < 8; i += 1) await attempt("target@example.com");
    const targeted = create.mock.calls.slice(20).map(([call]) => call.data.metadata.identifierHash);
    expect(targeted).toHaveLength(6);
    expect(new Set(targeted).size).toBe(1);
  });

  it("records locked accounts", async () => {
    const data = await recorded(new LockedAuth(), {});
    expect(data.metadata).toEqual({ reason: "locked" });
  });

  it("recognises Payload auth errors whose class names were minified", async () => {
    expect((await recorded(withMinifiedName(new AuthenticationError()), {})).metadata).toEqual({
      reason: "invalid_credentials",
    });
    expect((await recorded(withMinifiedName(new LockedAuth()), {})).metadata).toEqual({
      reason: "locked",
    });
  });

  it("recognises subclasses of Payload auth errors", async () => {
    class CustomAuthenticationError extends AuthenticationError {}
    expect((await recorded(new CustomAuthenticationError(), {})).metadata).toEqual({
      reason: "invalid_credentials",
    });
  });

  it("ignores other errors and other routes", async () => {
    const a = setup(Object.assign(new Error("x"), { name: "AuthenticationError" }));
    await hook(a.args as never);
    expect(a.create).not.toHaveBeenCalled();
    const b = setup(new AuthenticationError(), "https://example.com/api/users/me");
    await hook(b.args as never);
    expect(b.create).not.toHaveBeenCalled();
  });

  it.each(["%6Cogin", "%6c%6Fgin", "l%6Fgin", "LOGIN", "Log%49n", "login/", "%6Cogin//"])(
    "records a failed login whose path is written as %s, like the plain path",
    async (lastSegment) => {
      const plain = setup(new AuthenticationError());
      await hook(plain.args as never);
      const encoded = setup(
        new AuthenticationError(),
        `https://example.com/api/users/${lastSegment}`
      );
      await hook(encoded.args as never);
      expect(encoded.create).toHaveBeenCalledTimes(1);
      expect(encoded.create.mock.calls[0]?.[0].data).toMatchObject({
        action: "auth.login_failed",
        target: { kind: "auth", slug: "users" },
        metadata: plain.create.mock.calls[0]?.[0].data.metadata,
      });
    }
  );

  it("records a failed login whose url is only a path", async () => {
    const { create, args } = setup(new AuthenticationError(), "/api/users/%6Cogin");
    await hook(args as never);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it.each(["%6Cogout", "users%2Flogin", "login%2Fme", "%6Cogin%20"])(
    "ignores a path whose last segment %s does not decode to login",
    async (lastSegment) => {
      const { create, args } = setup(
        new AuthenticationError(),
        `https://example.com/api/${lastSegment}`
      );
      await hook(args as never);
      expect(create).not.toHaveBeenCalled();
    }
  );

  it("records nothing and does not throw when the path has a malformed escape", async () => {
    const { create, args } = setup(
      new AuthenticationError(),
      "https://example.com/api/users/%E0%A4%A"
    );
    await expect(hook(args as never)).resolves.toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });
});

const variable = (name: string) => ({
  name: { value: name },
  value: { kind: "Variable", name: { value: name } },
});

describe("failed login hook over GraphQL", () => {
  const hook = buildFailedLoginHook(normalizeOptions());
  const collections = {
    users: { config: { slug: "users", auth: {} } },
    "api-users": { config: { slug: "api-users", auth: {}, graphQL: { singularName: "Bot" } } },
    hidden: { config: { slug: "hidden", auth: {}, graphQL: false } },
    sso: { config: { slug: "sso", auth: { disableLocalStrategy: true } } },
    posts: { config: { slug: "posts" } },
  };
  const graphQLErrorWithoutCollection = (
    mutation: string,
    originalError: Error,
    variables?: Record<string, unknown>,
    field: Record<string, unknown> = {
      name: { value: mutation },
      arguments: [variable("email"), variable("password")],
    }
  ) => {
    const create = vi.fn().mockResolvedValue({});
    const error = Object.assign(new Error("x"), {
      name: "GraphQLError",
      path: [(field.alias as { value?: string } | undefined)?.value ?? mutation],
      nodes: [field],
      originalError,
    });
    const req = {
      context: {},
      user: null,
      payloadAPI: "GraphQL",
      headers: new Headers(),
      url: "https://example.com/api/graphql",
      data: { query: "mutation { ... }", variables },
      payload: fakePayload(create, { collections }),
    };
    return { create, args: { error, req, context: {}, graphqlResult: {} } };
  };
  const credentials = { email: "who@example.com", password: "hunter2-password" };

  it("maps login<Singular> to the auth collection and records the failure", async () => {
    const { create, args } = graphQLErrorWithoutCollection(
      "loginUser",
      new AuthenticationError(),
      credentials
    );
    await hook(args as never);
    const call = create.mock.calls[0]?.[0];
    expect(call.req.transactionID).toBeUndefined();
    expect(call.data).toMatchObject({
      action: "auth.login_failed",
      status: "failure",
      via: "graphql",
      actor: { type: "anonymous" },
      target: { kind: "auth", slug: "users" },
      metadata: { reason: "invalid_credentials", identifierHash: expect.any(String) },
    });
    expect(JSON.stringify(call.data)).not.toContain("who@example.com");
    expect(JSON.stringify(call.data)).not.toContain("hunter2-password");
  });

  it("records a login mutation sent under an alias, with the identifier written inline", async () => {
    const { create, args } = graphQLErrorWithoutCollection(
      "loginUser",
      new AuthenticationError(),
      undefined,
      {
        name: { value: "loginUser" },
        alias: { value: "attempt" },
        arguments: [
          { name: { value: "email" }, value: { kind: "StringValue", value: "who@example.com" } },
          { name: { value: "password" }, value: { kind: "StringValue", value: "x" } },
        ],
      }
    );
    await hook(args as never);
    const rest = setup(new AuthenticationError());
    await hook(rest.args as never);
    expect(create.mock.calls[0]?.[0].data).toMatchObject({
      target: { slug: "users" },
      metadata: {
        reason: "invalid_credentials",
        identifierHash: rest.create.mock.calls[0]?.[0].data.metadata.identifierHash,
      },
    });
  });

  it("uses the collection's graphQL singular name and records locks", async () => {
    const { create, args } = graphQLErrorWithoutCollection(
      "loginBot",
      withMinifiedName(new LockedAuth())
    );
    await hook(args as never);
    expect(create.mock.calls[0]?.[0].data).toMatchObject({
      target: { slug: "api-users" },
      metadata: { reason: "locked" },
    });
    expect(create.mock.calls[0]?.[0].data.metadata).toEqual({ reason: "locked" });
  });

  it("ignores other mutations, other errors and collections without GraphQL login", async () => {
    for (const [field, originalError] of [
      ["meUser", new AuthenticationError()],
      ["loginUser", new ValidationError({ errors: [] })],
      ["loginUser", Object.assign(new Error("x"), { name: "AuthenticationError" })],
      ["loginHidden", new AuthenticationError()],
      ["loginSso", new AuthenticationError()],
      ["loginPost", new AuthenticationError()],
    ] as const) {
      const { create, args } = graphQLErrorWithoutCollection(field, originalError);
      await hook(args as never);
      expect(create).not.toHaveBeenCalled();
    }
  });
});

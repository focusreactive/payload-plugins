import type { Payload, PayloadRequest } from "payload";
import { describe, expect, it, vi } from "vitest";
import { COMMENTS_ENDPOINT_PATHS } from "../../src/constants";
import { commentsEndpoints } from "../../src/endpoints";
import { fetchMentionableUsers } from "../../src/services/fetchMentionableUsers";
import { fetchFieldLabels } from "../../src/services/fieldLabels/fetchFieldLabels";
import { getDocumentTitles } from "../../src/services/getDocumentTitles";
import type { Comment, ServiceContext } from "../../src/types";

const USER = { id: 7, collection: "users" };

function makePayload(overrides: Record<string, unknown> = {}) {
  return {
    config: {
      admin: {
        user: "users",
        custom: {
          commentsPlugin: {
            collections: ["pages", "posts"],
            globals: ["header"],
            documentTitleFields: { pages: "title" },
          },
        },
      },
    },
    collections: {
      pages: { config: { fields: [{ name: "title", type: "text", label: "Title" }] } },
      secrets: { config: { fields: [{ name: "email", type: "email", label: "Email" }] } },
    },
    globals: {
      header: { config: { fields: [{ name: "nav", type: "text", label: "Nav" }] } },
      settings: { config: { fields: [{ name: "apiKey", type: "text", label: "Key" }] } },
    },
    find: vi.fn(),
    findByID: vi.fn(),
    findGlobal: vi.fn(),
    logger: { error: vi.fn() },
    ...overrides,
  } as unknown as Payload & {
    find: ReturnType<typeof vi.fn>;
    findByID: ReturnType<typeof vi.fn>;
    findGlobal: ReturnType<typeof vi.fn>;
  };
}

function ctx(payload: Payload): ServiceContext {
  return { payload, user: USER as never, headers: new Headers() };
}

function findEndpoint(path: string) {
  const endpoint = commentsEndpoints.find((e) => e.path === path);
  if (!endpoint) throw new Error(`Endpoint ${path} is not registered`);
  return endpoint;
}

describe("endpoint authentication", () => {
  it.each(Object.values(COMMENTS_ENDPOINT_PATHS))(
    "%s refuses requests without a user and never touches the database",
    async (path) => {
      const payload = makePayload();
      const req = {
        user: null,
        payload,
        headers: new Headers(),
        json: async () => ({ comments: [{ collectionSlug: "pages", documentId: 1 }] }),
      } as unknown as PayloadRequest;

      const res = await findEndpoint(path).handler(req);

      expect(res.status).toBe(401);
      expect(payload.find).not.toHaveBeenCalled();
      expect(payload.findByID).not.toHaveBeenCalled();
      expect(payload.findGlobal).not.toHaveBeenCalled();
    }
  );
});

describe("getDocumentTitles", () => {
  it("reads configured collections as the caller with access control on", async () => {
    const payload = makePayload();
    payload.find.mockResolvedValue({ docs: [{ id: 1, title: "Home" }] });

    const res = await getDocumentTitles(ctx(payload), {
      comments: [{ collectionSlug: "pages", documentId: 1 } as Comment],
      locale: "en",
    });

    expect(res).toEqual({ success: true, data: { pages: { "1": "Home" } } });
    expect(payload.find).toHaveBeenCalledWith(
      expect.objectContaining({ collection: "pages", overrideAccess: false, user: USER })
    );
  });

  it("refuses collections the plugin is not configured for", async () => {
    const payload = makePayload();

    const res = await getDocumentTitles(ctx(payload), {
      comments: [{ collectionSlug: "secrets", documentId: 1 } as Comment],
    });

    expect(res).toEqual({ success: true, data: {} });
    expect(payload.find).not.toHaveBeenCalled();
  });

  it("ignores a caller-supplied title field and uses the configured one", async () => {
    const payload = makePayload();
    payload.find.mockResolvedValue({ docs: [{ id: 1, title: "Home", email: "x@example.com" }] });

    const res = await getDocumentTitles(ctx(payload), {
      comments: [{ collectionSlug: "pages", documentId: 1 } as Comment],
      documentTitleFields: { pages: "email" },
    } as never);

    expect(res).toEqual({ success: true, data: { pages: { "1": "Home" } } });
  });

  it("falls back to ids when the caller has no read access", async () => {
    const payload = makePayload();
    payload.find.mockRejectedValue(new Error("Forbidden"));

    const res = await getDocumentTitles(ctx(payload), {
      comments: [{ collectionSlug: "pages", documentId: 3 } as Comment],
    });

    expect(res).toEqual({ success: true, data: { pages: { "3": "3" } } });
  });
});

describe("fetchFieldLabels", () => {
  it("resolves labels for configured collections, reading as the caller", async () => {
    const payload = makePayload();
    payload.findByID.mockResolvedValue({ id: 1, title: "Home" });

    const res = await fetchFieldLabels(ctx(payload), {
      comments: [{ collectionSlug: "pages", documentId: 1, fieldPath: "title" } as Comment],
    });

    expect(res.success).toBe(true);
    expect(res.success && res.data.pages?.[1]?.title).toBeTruthy();
    for (const call of payload.findByID.mock.calls) {
      expect(call[0]).toMatchObject({ overrideAccess: false, user: USER });
    }
  });

  it("refuses unconfigured collections and globals", async () => {
    const payload = makePayload();

    const res = await fetchFieldLabels(ctx(payload), {
      comments: [
        { collectionSlug: "secrets", documentId: 1, fieldPath: "email" } as Comment,
        { globalSlug: "settings", fieldPath: "apiKey" } as Comment,
      ],
    });

    expect(res).toEqual({ success: true, data: {} });
    expect(payload.findByID).not.toHaveBeenCalled();
    expect(payload.findGlobal).not.toHaveBeenCalled();
  });
});

describe("fetchMentionableUsers", () => {
  it("returns id and display name only, never the email", async () => {
    const payload = makePayload();
    payload.find.mockResolvedValue({
      docs: [
        { id: 1, name: "Ada", email: "ada@example.com" },
        { id: 2, name: "", email: "bob@example.com" },
      ],
    });

    const res = await fetchMentionableUsers(ctx(payload));

    expect(res).toEqual({
      success: true,
      data: [
        { id: 1, name: "Ada" },
        { id: 2, name: "Unknown user" },
      ],
    });
    expect(JSON.stringify(res)).not.toContain("@example.com");
    expect(payload.find.mock.calls[0][0].select).not.toHaveProperty("email");
  });
});

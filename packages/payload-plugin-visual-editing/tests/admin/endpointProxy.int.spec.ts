import { describe, expect, it, vi } from "vitest";

import {
  answerEndpointRequest,
  PROXIED_BODY_LIMIT_BYTES,
  PROXIED_UPLOAD_LIMIT_BYTES,
} from "../../src/admin/inlineEditing/endpointProxy";
import { endpointRequestOf } from "../../src/admin/inlineEditing/pageMessages";
import {
  VE_BLOCK_TEMPLATE_PATH,
  VE_BLOCK_TEMPLATES_PATH,
  VE_DOCUMENTS_PATH,
  VE_ENDPOINT_ANSWER_TYPE,
  VE_ENDPOINT_REQUEST_TYPE,
  VE_FIELD_EDIT_PATH,
  VE_MEDIA_OPTIONS_PATH,
  VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN,
  VE_PREVIEW_GRANT_PATH,
  VE_RICH_TEXT_VALUE_PATH,
  VE_ROW_OPERATION_PATH,
  VE_ROW_OPTIONS_PATH,
} from "../../src/shared/protocol";

const API = "https://cms.example.com/api";

const HEADER_LABEL = {
  collectionSlug: "header",
  docId: "3",
  key: "nav.row-1.label",
  kind: "collection",
  locale: "en",
};

const IMAGE = { ...HEADER_LABEL, key: "logo" };

const file = new File(["pixels"], "logo.png", { type: "image/png" });

const requestOf = (path: string, body: unknown = HEADER_LABEL, extra: object = {}) => ({
  body,
  path,
  requestId: "r-1",
  type: VE_ENDPOINT_REQUEST_TYPE,
  ...extra,
});

const answered = (answer: unknown, ok = true) =>
  Promise.resolve({ json: () => Promise.resolve(answer), ok } as Response);

const tellOf = () => vi.fn<(message: unknown) => void>();

describe("the endpoints the admin calls for the preview page", () => {
  it.each([
    VE_FIELD_EDIT_PATH,
    VE_RICH_TEXT_VALUE_PATH,
    VE_MEDIA_OPTIONS_PATH,
    VE_DOCUMENTS_PATH,
    VE_BLOCK_TEMPLATES_PATH,
    VE_ROW_OPERATION_PATH,
    VE_ROW_OPTIONS_PATH,
  ])("takes a request for %s", (path) => {
    expect(endpointRequestOf(requestOf(path))).toEqual({
      body: HEADER_LABEL,
      path,
      requestId: "r-1",
    });
  });

  it("takes no request of the page for what a template holds", () => {
    expect(endpointRequestOf(requestOf(VE_BLOCK_TEMPLATE_PATH))).toBeNull();
  });

  it("takes no request for another path, for a URL or without an id", () => {
    expect(endpointRequestOf(requestOf(VE_PREVIEW_GRANT_PATH))).toBeNull();
    expect(endpointRequestOf(requestOf("https://elsewhere.example/api/users"))).toBeNull();
    expect(endpointRequestOf({ ...requestOf(VE_FIELD_EDIT_PATH), requestId: 1 })).toBeNull();
    expect(endpointRequestOf({ ...requestOf(VE_FIELD_EDIT_PATH), type: "ve:other" })).toBeNull();
  });

  it("posts the body as JSON with the session of the editor and tells the page the answer", async () => {
    const fetchOf = vi.fn(() => answered({ saved: true }));
    const tell = tellOf();

    await answerEndpointRequest(
      endpointRequestOf(requestOf(VE_FIELD_EDIT_PATH, { ...HEADER_LABEL, value: "Docs" }))!,
      API,
      tell,
      fetchOf
    );

    expect(fetchOf).toHaveBeenCalledWith(`${API}${VE_FIELD_EDIT_PATH}`, {
      body: JSON.stringify({ ...HEADER_LABEL, value: "Docs" }),
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      method: "POST",
    });
    expect(tell).toHaveBeenCalledWith({
      answer: { saved: true },
      ok: true,
      requestId: "r-1",
      type: VE_ENDPOINT_ANSWER_TYPE,
    });
  });

  it("tells the page a refusal of the endpoint and no answer when the request fails", async () => {
    const tell = tellOf();
    const request = endpointRequestOf(requestOf(VE_FIELD_EDIT_PATH))!;

    await answerEndpointRequest(request, API, tell, () => answered({ reason: "no-drafts" }, false));
    await answerEndpointRequest(request, API, tell, () => Promise.reject(new Error("offline")));

    expect(tell.mock.calls.map(([message]) => message)).toEqual([
      expect.objectContaining({ answer: { reason: "no-drafts" }, ok: false }),
      expect.objectContaining({ answer: null, ok: false }),
    ]);
  });

  it("posts no body larger than the limit and tells the page it could not be read", async () => {
    const fetchOf = vi.fn(() => answered({ saved: true }));
    const tell = tellOf();
    const body = { ...HEADER_LABEL, value: "a".repeat(PROXIED_BODY_LIMIT_BYTES) };

    await answerEndpointRequest(
      endpointRequestOf(requestOf(VE_FIELD_EDIT_PATH, body))!,
      API,
      tell,
      fetchOf
    );

    expect(fetchOf).not.toHaveBeenCalled();
    expect(tell).toHaveBeenCalledWith(
      expect.objectContaining({ answer: { reason: "unreadable" }, ok: false })
    );
  });

  describe("an upload", () => {
    const uploadRequest = (collection: string) =>
      endpointRequestOf(
        requestOf(VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN, { ...IMAGE, collection }, { file })
      )!;

    it("goes into the collection the field takes, once the endpoint named it", async () => {
      const fetchOf = vi.fn((url: RequestInfo | URL) =>
        String(url).endsWith(VE_MEDIA_OPTIONS_PATH)
          ? answered({ collection: "media", documents: [], hasNextPage: false })
          : answered({ doc: { id: 9 } })
      );
      const tell = tellOf();

      await answerEndpointRequest(uploadRequest("media"), API, tell, fetchOf);

      expect(fetchOf.mock.calls.map(([url]) => url)).toEqual([
        `${API}${VE_MEDIA_OPTIONS_PATH}`,
        `${API}/media?depth=0`,
      ]);
      expect(tell).toHaveBeenCalledWith(
        expect.objectContaining({ answer: { doc: { id: 9 } }, ok: true })
      );
    });

    it("is refused for a collection the field does not take", async () => {
      const fetchOf = vi.fn(() => answered({ collection: "media", documents: [] }));
      const tell = tellOf();

      await answerEndpointRequest(uploadRequest("users"), API, tell, fetchOf);

      expect(fetchOf).toHaveBeenCalledTimes(1);
      expect(tell).toHaveBeenCalledWith(
        expect.objectContaining({ answer: { reason: "not-editable" }, ok: false })
      );
    });

    it("is not sent for a file larger than the limit", async () => {
      const large = new File([new Uint8Array(PROXIED_UPLOAD_LIMIT_BYTES + 1)], "huge.png");
      const fetchOf = vi.fn(() => answered({ collection: "media", documents: [] }));
      const tell = tellOf();
      const request = endpointRequestOf(
        requestOf(
          VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN,
          { ...IMAGE, collection: "media" },
          { file: large }
        )
      )!;

      await answerEndpointRequest(request, API, tell, fetchOf);

      expect(fetchOf).not.toHaveBeenCalled();
      expect(tell).toHaveBeenCalledWith(
        expect.objectContaining({ answer: { reason: "unreadable" }, ok: false })
      );
    });

    it("is not taken without a file", () => {
      expect(
        endpointRequestOf(
          requestOf(VE_MEDIA_UPLOAD_THROUGH_THE_ADMIN, { ...IMAGE, collection: "media" })
        )
      ).toBeNull();
    });
  });
});

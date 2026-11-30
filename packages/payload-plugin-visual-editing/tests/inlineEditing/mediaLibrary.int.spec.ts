import { beforeEach, describe, expect, it, vi } from "vitest";

import type { MediaLibrary } from "../../src/client/inlineEditing/mediaLibrary";
import type { MediaApi } from "../../src/shared/mediaApi";

import {
  createMediaLibrary,
  FIELD_REFUSED,
  UPLOAD_REFUSED,
} from "../../src/client/inlineEditing/mediaLibrary";
import {
  MEDIA_REFUSED,
  payloadMediaApi,
  uploadingOnlyIntoTheCollectionOfTheField,
} from "../../src/shared/mediaApi";

import type { MediaApiInMemory } from "../support/mediaApi";
import { mediaApiInMemory, UNREACHABLE } from "../support/mediaApi";

const PAYLOAD_API = "https://cms.example.com/api";

const FIELD = {
  collectionSlug: "page",
  docId: "1",
  key: "image",
  kind: "collection",
  locale: "en",
} as const;

const REQUEST = {
  ...FIELD,
  page: 2,
  search: "light",
} as const;

const LIGHTHOUSE = {
  alt: "A lighthouse",
  filename: "lighthouse.jpg",
  height: 600,
  id: 9,
  thumbnailUrl: "/api/media/file/lighthouse-small.jpg",
  url: "/api/media/file/lighthouse.jpg",
  width: 800,
};

const answerOf = (body: unknown, ok = true, status = ok ? 200 : 500) =>
  Promise.resolve({ json: () => Promise.resolve(body), ok, status } as Response);

describe("the media API of Payload", () => {
  let fetchApi: ReturnType<typeof vi.fn>;
  let api: MediaApi;

  beforeEach(() => {
    fetchApi = vi.fn();
    api = payloadMediaApi(() => PAYLOAD_API, { fetch: fetchApi } as unknown as Window);
  });

  it("lists through the endpoint with the session of the editor", async () => {
    fetchApi.mockReturnValue(answerOf({ collection: "media", documents: [], hasNextPage: false }));

    await api.list(REQUEST);

    const [url, init] = fetchApi.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${PAYLOAD_API}/visual-editing/media-options`);
    expect(init).toMatchObject({ credentials: "include", method: "POST" });
    expect(JSON.parse(init.body as string)).toEqual(REQUEST);
  });

  it("posts the file to the collection with the session of the editor", async () => {
    const file = new File(["pixels"], "lighthouse.jpg", { type: "image/jpeg" });
    fetchApi.mockReturnValue(answerOf({ doc: LIGHTHOUSE }));

    await api.upload(FIELD, "media", file);

    const [url, init] = fetchApi.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${PAYLOAD_API}/media?depth=0`);
    expect(init).toMatchObject({ credentials: "include", method: "POST" });
    expect((init.body as FormData).get("file")).toBe(file);
    expect(init.headers).toBeUndefined();
  });

  it("answers the body and whether the server took the request, whatever its status", async () => {
    fetchApi.mockReturnValueOnce(answerOf({ reason: "not-editable" }, false, 404));
    expect(await api.list(REQUEST)).toEqual({ answer: { reason: "not-editable" }, ok: false });

    fetchApi.mockReturnValueOnce(answerOf({ reason: "signed-out" }, false, 422));
    expect(await api.list(REQUEST)).toEqual({ answer: { reason: "signed-out" }, ok: false });
  });

  it("answers no body for one it cannot read, and fails when the server cannot be reached", async () => {
    fetchApi.mockReturnValueOnce(
      Promise.resolve({ json: () => Promise.reject(new SyntaxError("html")), ok: true } as Response)
    );
    expect(await api.list(REQUEST)).toEqual({ answer: null, ok: true });

    fetchApi.mockRejectedValueOnce(new Error("offline"));
    await expect(api.list(REQUEST)).rejects.toThrow("offline");
  });
});

describe("the media library of a page of its own", () => {
  let api: MediaApiInMemory;
  let library: MediaLibrary;

  beforeEach(() => {
    api = mediaApiInMemory();
    library = createMediaLibrary(() => api);
  });

  describe("listing", () => {
    it("asks the API for the page and search of the field", async () => {
      await library.list(REQUEST);

      expect(api.asked).toEqual([{ list: REQUEST }]);
    });

    it("answers the collection, its documents and whether more follow", async () => {
      api.listsWith({
        answer: {
          collection: "media",
          descriptionField: "alt",
          documents: [LIGHTHOUSE],
          hasNextPage: true,
        },
        ok: true,
      });

      expect(await library.list(REQUEST)).toEqual({
        collection: "media",
        descriptionField: "alt",
        documents: [LIGHTHOUSE],
        hasNextPage: true,
      });
    });

    it("leaves out a document it cannot show", async () => {
      api.listsWith({
        answer: { collection: "media", documents: [{ id: 1 }, LIGHTHOUSE, null] },
        ok: true,
      });

      expect(await library.list(REQUEST)).toMatchObject({ documents: [LIGHTHOUSE] });
    });

    it("says so when the endpoint answers that the field takes no media from the page", async () => {
      api.listsWith({
        answer: { collection: null, documents: [], reason: "not-editable" },
        ok: false,
      });

      expect(await library.list(REQUEST)).toBe(FIELD_REFUSED);
    });

    it("answers nothing for a refusal of another reason", async () => {
      api.listsWith({
        answer: { collection: null, documents: [], reason: "signed-out" },
        ok: false,
      });
      expect(await library.list(REQUEST)).toBeNull();

      api.listsWith({ answer: { collection: null, documents: [] }, ok: false });
      expect(await library.list(REQUEST)).toBeNull();
    });

    it("answers nothing when the endpoint refuses, answers no list or cannot be reached", async () => {
      api.listsWith({ answer: { collection: null, documents: [] }, ok: false });
      expect(await library.list(REQUEST)).toBeNull();

      api.listsWith({ answer: "<html>", ok: true });
      expect(await library.list(REQUEST)).toBeNull();

      api.listsWith({ answer: null, ok: true });
      expect(await library.list(REQUEST)).toBeNull();

      api.listsWith(UNREACHABLE);
      expect(await library.list(REQUEST)).toBeNull();
    });
  });

  describe("uploading", () => {
    const file = new File(["pixels"], "lighthouse.jpg", { type: "image/jpeg" });

    it("asks the API to upload the file to the collection of the field", async () => {
      api.uploadsWith({ answer: { doc: LIGHTHOUSE }, ok: true });

      await library.upload(FIELD, "media", "alt", file);

      expect(api.asked).toEqual([{ upload: { collection: "media", field: FIELD, file } }]);
    });

    it("answers the created document, with the address Payload gave its thumbnail", async () => {
      const { thumbnailUrl, ...created } = LIGHTHOUSE;
      api.uploadsWith({ answer: { doc: { ...created, thumbnailURL: thumbnailUrl } }, ok: true });

      expect(await library.upload(FIELD, "media", "alt", file)).toEqual({ media: LIGHTHOUSE });
    });

    it("answers the description of the created document from the field that describes the files", async () => {
      const { alt, ...created } = LIGHTHOUSE;
      api.uploadsWith({ answer: { doc: { ...created, caption: alt } }, ok: true });

      expect(await library.upload(FIELD, "media", "caption", file)).toEqual({ media: LIGHTHOUSE });
      expect(await library.upload(FIELD, "media", null, file)).toEqual({ media: created });
    });

    it("answers the message of the server when it refuses the file", async () => {
      api.uploadsWith({
        answer: { errors: [{ message: "The following field is invalid: alt" }] },
        ok: false,
      });

      expect(await library.upload(FIELD, "media", "alt", file)).toEqual({
        error: "The following field is invalid: alt",
      });
    });

    it("answers a message of its own when the server gives none or cannot be reached", async () => {
      api.uploadsWith({ answer: null, ok: false });
      expect(await library.upload(FIELD, "media", "alt", file)).toEqual({ error: UPLOAD_REFUSED });

      api.uploadsWith(UNREACHABLE);
      expect(await library.upload(FIELD, "media", "alt", file)).toEqual({ error: UPLOAD_REFUSED });
    });
  });
});

describe("an upload only into the collection of the field", () => {
  const file = new File(["pixels"], "lighthouse.jpg", { type: "image/jpeg" });
  let api: MediaApiInMemory;

  beforeEach(() => {
    api = mediaApiInMemory();
    api.uploadsWith({ answer: { doc: LIGHTHOUSE }, ok: true });
  });

  it("lists as the API lists and uploads into the collection named for the field", async () => {
    const collectionOf = vi.fn(() => Promise.resolve("media"));
    const guarded = uploadingOnlyIntoTheCollectionOfTheField(api, collectionOf);

    await guarded.list(REQUEST);
    expect(await guarded.upload(FIELD, "media", file)).toEqual({
      answer: { doc: LIGHTHOUSE },
      ok: true,
    });

    expect(collectionOf).toHaveBeenCalledWith(FIELD);
    expect(api.asked).toEqual([
      { list: REQUEST },
      { upload: { collection: "media", field: FIELD, file } },
    ]);
  });

  it("refuses another collection or a field nothing is named for, and asks the API nothing", async () => {
    const intoMedia = uploadingOnlyIntoTheCollectionOfTheField(api, () => Promise.resolve("media"));
    const intoNothing = uploadingOnlyIntoTheCollectionOfTheField(api, () => Promise.resolve(null));

    expect(await intoMedia.upload(FIELD, "users", file)).toEqual(MEDIA_REFUSED);
    expect(await intoNothing.upload(FIELD, "media", file)).toEqual(MEDIA_REFUSED);
    expect(MEDIA_REFUSED).toEqual({ answer: { reason: "not-editable" }, ok: false });
    expect(api.asked).toEqual([]);
  });
});

describe("the media library of a page that asks another API, such as the admin's", () => {
  const file = new File(["pixels"], "lighthouse.jpg", { type: "image/jpeg" });
  const NO_ANSWER = { answer: null, ok: false };
  let api: { list: ReturnType<typeof vi.fn>; upload: ReturnType<typeof vi.fn> };
  let apiOf: ReturnType<typeof vi.fn>;
  let library: MediaLibrary;

  beforeEach(() => {
    api = { list: vi.fn(), upload: vi.fn() };
    apiOf = vi.fn(() => api as unknown as MediaApi);
    library = createMediaLibrary(apiOf);
  });

  it("asks the API of the field it lists or uploads for", async () => {
    api.list.mockResolvedValue({ answer: { collection: "media", documents: [] }, ok: true });
    api.upload.mockResolvedValue({ answer: { doc: LIGHTHOUSE }, ok: true });

    await library.list(REQUEST);
    await library.upload(FIELD, "media", "alt", file);

    expect(apiOf.mock.calls).toEqual([[REQUEST], [FIELD]]);
    expect(api.list).toHaveBeenCalledWith(REQUEST);
    expect(api.upload).toHaveBeenCalledWith(FIELD, "media", file);
  });

  it("says the field is refused when the API refuses it, and answers nothing without an answer", async () => {
    api.list.mockResolvedValueOnce({ answer: { reason: "not-editable" }, ok: false });
    expect(await library.list(REQUEST)).toBe(FIELD_REFUSED);

    api.list.mockResolvedValueOnce(NO_ANSWER);
    expect(await library.list(REQUEST)).toBeNull();
  });

  it("answers the message of the server the API passes on, or its own without one", async () => {
    api.upload.mockResolvedValueOnce({
      answer: { errors: [{ message: "The file is too large" }] },
      ok: false,
    });
    expect(await library.upload(FIELD, "media", "alt", file)).toEqual({
      error: "The file is too large",
    });

    api.upload.mockResolvedValueOnce(NO_ANSWER);
    expect(await library.upload(FIELD, "media", "alt", file)).toEqual({ error: UPLOAD_REFUSED });

    api.upload.mockResolvedValueOnce({ answer: { reason: "not-editable" }, ok: false });
    expect(await library.upload(FIELD, "media", "alt", file)).toEqual({ error: UPLOAD_REFUSED });
  });
});

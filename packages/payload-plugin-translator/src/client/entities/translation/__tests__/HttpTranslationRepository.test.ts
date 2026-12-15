import { afterEach, describe, expect, it, vi } from "vitest";

import type { StubAccess } from "./stub-world/http/createStubRoutes.js";
import { REQUEST_TIMEOUT_MS, createRequest } from "../../../shared/api/createRequest.js";
import { ApiRequestError } from "../../../shared/api/errors/ApiRequestError.js";
import {
  FIELD_TRANSLATION_TIMEOUT_MS,
  HttpTranslationRepository,
} from "../api/HttpTranslationRepository.js";
import { inProcessFetch } from "./inProcessFetch.fixture.js";
import { describeTranslationRepositoryContract } from "./TranslationRepository.contract.js";

const LOCALES = { source: "en", targets: ["de", "fr"] };
const DOCUMENTS = [
  { kind: "collection", collection: "pages", id: "1" },
  { kind: "collection", collection: "pages", id: "2" },
  { kind: "global", global: "pages" },
] as const;

const stubServer = (
  access: StubAccess = {
    translate: () => true,
    translateInBulk: () => true,
  }
) => {
  const { fetch, baseURL, world } = inProcessFetch({
    documents: DOCUMENTS,
    locales: LOCALES,
    access,
  });
  return { repository: new HttpTranslationRepository(createRequest({ baseURL, fetch })), world };
};

const overStub = (access?: StubAccess) => stubServer(access).repository;

/** Never answers; rejects with the abort reason when the signal fires, as a browser fetch does. */
const hanging: typeof globalThis.fetch = (_input, init) =>
  new Promise((_resolve, reject) => {
    init?.signal?.addEventListener("abort", () => reject(init.signal?.reason));
  });

const refusalOf = (pending: Promise<unknown>): Promise<unknown> =>
  pending.then(() => null).catch((error: unknown) => error);

describeTranslationRepositoryContract("http over the stub's handlers", () => {
  const { repository, world } = stubServer();
  return {
    repository,
    locales: LOCALES,
    failRunInFlight: (collection, id) => {
      world.settle({ collection, id }, "failed");
    },
  };
});

describe("HttpTranslationRepository", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it("rejects a read as forbidden when the guard refuses", async () => {
    const refusing: StubAccess = {
      translate: async () => false,
      translateInBulk: async () => false,
    };

    const refusal = await refusalOf(
      overStub(refusing).getDocumentState({ kind: "collection", collection: "pages", id: "1" })
    );

    expect(refusal).toBeInstanceOf(ApiRequestError);
    expect(refusal).toMatchObject({ reason: "forbidden", status: 403 });
  });

  it("refuses enqueue-list when translateInBulk refuses and nothing else because of it", async () => {
    const onlyBulkRefused: StubAccess = { translate: () => true, translateInBulk: () => false };
    const repository = overStub(onlyBulkRefused);

    const bulk = await refusalOf(
      repository.enqueueList({ target_lng: ["de"], collection_slug: "pages", collection_id: ["1"] })
    );
    const read = await refusalOf(
      repository.getDocumentState({ kind: "collection", collection: "pages", id: "1" })
    );

    expect(bulk).toMatchObject({ reason: "forbidden", status: 403 });
    expect(read).toBeNull();
  });

  it("refuses every other route when translate refuses, and enqueue-list only by its own right", async () => {
    const onlyTranslateRefused: StubAccess = {
      translate: () => false,
      translateInBulk: () => true,
    };
    const repository = overStub(onlyTranslateRefused);

    const read = await refusalOf(
      repository.getDocumentState({ kind: "collection", collection: "pages", id: "1" })
    );
    const single = await refusalOf(
      repository.enqueueDocument({
        target_lng: ["de"],
        collection_slug: "pages",
        collection_id: ["1"],
      })
    );
    const bulk = await refusalOf(
      repository.enqueueList({ target_lng: ["de"], collection_slug: "pages", collection_id: ["1"] })
    );

    expect(read).toMatchObject({ reason: "forbidden", status: 403 });
    expect(single).toMatchObject({ reason: "forbidden", status: 403 });
    expect(bulk).not.toMatchObject({ reason: "forbidden" });
  });

  it("answers a cancel the server took whole as nothing refused", async () => {
    const repository = overStub();
    await repository.enqueueDocument({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["1"],
    });
    expect(await repository.cancel({ collection: "pages", ids: ["1"] })).toEqual({ refused: [] });
  });

  it("rejects running a run that is already running as busy, and a document with no run as not found", async () => {
    const repository = overStub();
    await repository.enqueueDocument({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["1"],
    });
    const document = { kind: "collection", collection: "pages", id: "1" } as const;
    await repository.runNow(document);

    expect(await refusalOf(repository.runNow(document))).toMatchObject({ reason: "busy" });
    expect(
      await refusalOf(
        repository.runNow({ kind: "collection", collection: "pages", id: "nobody" } as const)
      )
    ).toMatchObject({ reason: "not-found" });
  });

  it("resolves a run-now the server answers with an empty 204", async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 204 }));
    const repository = new HttpTranslationRepository(
      createRequest({ baseURL: "/api/translator", fetch })
    );

    await expect(
      repository.runNow({ kind: "collection", collection: "pages", id: "1" })
    ).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("waits longer for a field translation than for any other request", async () => {
    vi.useFakeTimers();
    const repository = new HttpTranslationRepository(
      createRequest({ baseURL: "/api/translator", fetch: hanging })
    );
    let settled = false;
    const pending = refusalOf(
      repository.translateField(
        { kind: "collection", collection: "pages", id: "1" },
        { field_path: "title", target_lng: "de" }
      )
    ).finally(() => {
      settled = true;
    });

    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(FIELD_TRANSLATION_TIMEOUT_MS - REQUEST_TIMEOUT_MS);

    expect(await pending).toMatchObject({ reason: "timeout" });
  });
});

const recordingFetch = () => {
  const paths: string[] = [];
  const fetch: typeof globalThis.fetch = (input) => {
    paths.push(new URL(String(input)).pathname);
    return Promise.resolve(Response.json({ data: { success: true, queued: 1 } }));
  };
  return { paths, fetch };
};

describe("the cancel route", () => {
  it("names the documents to cancel and never asks for the whole collection", async () => {
    const bodies: unknown[] = [];
    const fetch: typeof globalThis.fetch = (_input, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return Promise.resolve(Response.json({ data: { refused: [] } }));
    };
    const repository = new HttpTranslationRepository(
      createRequest({ baseURL: "http://host/api/translator", fetch })
    );

    await repository.cancel({ collection: "pages", ids: ["1", "3"] });

    expect(bodies).toStrictEqual([{ collection_slug: "pages", collection_id: ["1", "3"] }]);
  });
});

describe("the collection retry route", () => {
  const overFetch = (fetch: typeof globalThis.fetch) =>
    new HttpTranslationRepository(createRequest({ baseURL: "http://host/api/translator", fetch }));

  it("posts to the collection's retry path and returns the answer as it came", async () => {
    const calls: { path: string; method: string | undefined }[] = [];
    const fetch: typeof globalThis.fetch = (input, init) => {
      calls.push({ path: new URL(String(input)).pathname, method: init?.method });
      return Promise.resolve(Response.json({ data: { queued: 3, skipped: 1, more: true } }));
    };

    const answer = await overFetch(fetch).retryCollection("pages");

    expect(calls).toEqual([{ path: "/api/translator/retry/pages", method: "POST" }]);
    expect(answer).toEqual({ queued: 3, skipped: 1, more: true });
  });

  it("rejects with the server's message when the runner cannot retry", async () => {
    const fetch: typeof globalThis.fetch = () =>
      Promise.resolve(Response.json({ message: "This runner cannot retry." }, { status: 501 }));

    const refusal = await refusalOf(overFetch(fetch).retryCollection("pages"));

    expect(refusal).toBeInstanceOf(ApiRequestError);
    expect(refusal).toMatchObject({ status: 501, message: "This runner cannot retry." });
  });

  it("rejects as forbidden when the guard refuses", async () => {
    const refusing: StubAccess = { translate: () => true, translateInBulk: () => false };

    const refusal = await refusalOf(overStub(refusing).retryCollection("pages"));

    expect(refusal).toMatchObject({ reason: "forbidden", status: 403 });
  });
});

describe("the two enqueue routes", () => {
  const overFetch = (fetch: typeof globalThis.fetch) =>
    new HttpTranslationRepository(createRequest({ baseURL: "http://host/api/translator", fetch }));

  it("sends one document to the single-document route", async () => {
    const { paths, fetch } = recordingFetch();

    await overFetch(fetch).enqueueDocument({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["1"],
    });

    expect(paths).toStrictEqual(["/api/translator/enqueue"]);
  });

  it("sends a list of documents to the list route", async () => {
    const { paths, fetch } = recordingFetch();

    await overFetch(fetch).enqueueList({
      target_lng: ["de"],
      collection_slug: "pages",
      collection_id: ["1", "2"],
    });

    expect(paths).toStrictEqual(["/api/translator/enqueue-list"]);
  });
});

describe("the two field routes", () => {
  const answer = { data: { status: "translated", value: "Hallo" } };

  const recording = () => {
    const calls: { path: string; method: string | undefined; body: unknown }[] = [];
    const fetch: typeof globalThis.fetch = (input, init) => {
      calls.push({
        path: new URL(String(input)).pathname,
        method: init?.method,
        body: JSON.parse(String(init?.body)),
      });
      return Promise.resolve(Response.json(answer));
    };
    const repository = new HttpTranslationRepository(
      createRequest({ baseURL: "http://host/api/translator", fetch })
    );
    return { calls, repository };
  };

  it("posts a collection document's field to /field with the body as it was", async () => {
    const { calls, repository } = recording();
    await expect(
      repository.translateField(
        { kind: "collection", collection: "pages", id: "1" },
        { field_path: "title", target_lng: "de" }
      )
    ).resolves.toEqual(answer.data);

    expect(calls).toEqual([
      {
        path: "/api/translator/field",
        method: "POST",
        body: { collection_slug: "pages", doc_id: "1", field_path: "title", target_lng: "de" },
      },
    ]);
  });

  it("posts a global's field to its own route, the slug encoded, with the slug out of the body", async () => {
    const { calls, repository } = recording();

    await expect(
      repository.translateField(
        { kind: "global", global: "site header" },
        { field_path: "nav.0.label", target_lng: "de" }
      )
    ).resolves.toEqual(answer.data);

    expect(calls).toEqual([
      {
        path: "/api/translator/global/site%20header/field",
        method: "POST",
        body: { field_path: "nav.0.label", target_lng: "de" },
      },
    ]);
  });

  it("waits as long for a global's field as for a collection document's", async () => {
    vi.useFakeTimers();
    try {
      const repository = new HttpTranslationRepository(
        createRequest({ baseURL: "/api/translator", fetch: hanging })
      );
      let settled = false;
      const pending = refusalOf(
        repository.translateField(
          { kind: "global", global: "header" },
          { field_path: "announcement", target_lng: "de" }
        )
      ).finally(() => {
        settled = true;
      });

      await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(FIELD_TRANSLATION_TIMEOUT_MS - REQUEST_TIMEOUT_MS);

      expect(await pending).toMatchObject({ reason: "timeout" });
    } finally {
      vi.useRealTimers();
    }
  });
});

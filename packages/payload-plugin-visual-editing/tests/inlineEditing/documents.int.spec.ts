import { describe, expect, it, vi } from "vitest";

import type { EndpointCaller, EndpointReply } from "../../src/shared/endpointCaller";
import type { VeDocument } from "../../src/shared/protocol";

import { createDocuments } from "../../src/client/documents/documents";
import { VE_DOCUMENTS_LIMIT, VE_DOCUMENTS_PATH } from "../../src/shared/protocol";

const HEADER = { collectionSlug: "header", docId: "3", kind: "collection" } as const;
const FOOTER = { collectionSlug: "footer", kind: "global" } as const;
const CATEGORY = { collectionSlug: "categories", docId: "7", kind: "collection" } as const;

const HEADER_INFO = { ...HEADER, inline: "inline", label: "Header", title: "Main nav" } as const;
const CATEGORY_INFO = {
  ...CATEGORY,
  inline: "admin",
  label: "Category",
  reason: "no-drafts",
} as const;

type Asked = { documents: VeDocument[]; locale?: string };

const callerAnswering = (answer: (asked: Asked) => EndpointReply) => {
  const post = vi.fn(async (_path: string, body: unknown) => answer(body as Asked));
  return { caller: { post } as EndpointCaller, post };
};

const answeringWith =
  (...infos: readonly object[]) =>
  ({ documents }: Asked): EndpointReply => ({
    answer: {
      documents: infos.filter((info) =>
        documents.some(
          (document) => document.collectionSlug === (info as VeDocument).collectionSlug
        )
      ),
    },
    ok: true,
  });

const settled = () => new Promise((resolve) => setTimeout(resolve));

describe("the documents the page shows", () => {
  it("asks once for every document wanted in one turn and keeps what it is told", async () => {
    const { caller, post } = callerAnswering(answeringWith(HEADER_INFO, CATEGORY_INFO));
    const documents = createDocuments({ callerOf: () => caller, getLocale: () => "en" });

    documents.want([HEADER, CATEGORY]);
    documents.want([HEADER]);
    await settled();

    expect(post.mock.calls).toEqual([
      [VE_DOCUMENTS_PATH, { documents: [HEADER, CATEGORY], locale: "en" }],
    ]);
    expect(documents.infoOf(HEADER)).toEqual(HEADER_INFO);
    expect(documents.infoOf(CATEGORY)).toEqual(CATEGORY_INFO);
  });

  it("asks for a document it does not know when asked about it, and knows nothing until the answer", async () => {
    const { caller, post } = callerAnswering(answeringWith(HEADER_INFO));
    const documents = createDocuments({ callerOf: () => caller, getLocale: () => "en" });

    expect(documents.infoOf(HEADER)).toBeUndefined();
    await settled();

    expect(post).toHaveBeenCalledTimes(1);
    expect(documents.infoOf(HEADER)).toEqual(HEADER_INFO);
  });

  it("asks again in another locale", async () => {
    const { caller, post } = callerAnswering(answeringWith(HEADER_INFO));
    let locale = "en";
    const documents = createDocuments({ callerOf: () => caller, getLocale: () => locale });
    documents.want([HEADER]);
    await settled();

    locale = "es";
    documents.want([HEADER]);
    await settled();

    expect(post.mock.calls.map(([, body]) => (body as Asked).locale)).toEqual(["en", "es"]);
  });

  it("asks for no more documents at once than the endpoint answers", async () => {
    const { caller, post } = callerAnswering(() => ({ answer: { documents: [] }, ok: true }));
    const documents = createDocuments({ callerOf: () => caller, getLocale: () => undefined });
    const many = Array.from({ length: VE_DOCUMENTS_LIMIT + 1 }, (_, index) => ({
      ...HEADER,
      docId: String(index),
    }));

    documents.want(many);
    await settled();

    expect(post.mock.calls.map(([, body]) => (body as Asked).documents.length)).toEqual([
      VE_DOCUMENTS_LIMIT,
      1,
    ]);
  });

  it("knows nothing of a document the endpoint left out or could not answer, and does not ask again", async () => {
    const { caller, post } = callerAnswering(() => ({ answer: null, ok: false }));
    const documents = createDocuments({ callerOf: () => caller, getLocale: () => "en" });

    documents.want([FOOTER]);
    await settled();
    documents.want([FOOTER]);
    await settled();

    expect(documents.infoOf(FOOTER)).toBeUndefined();
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("asks once it can call the endpoint", async () => {
    const { caller, post } = callerAnswering(answeringWith(HEADER_INFO));
    let canCall = false;
    const documents = createDocuments({
      callerOf: () => (canCall ? caller : null),
      getLocale: () => "en",
    });
    documents.want([HEADER]);
    await settled();

    canCall = true;
    documents.askWanted();
    await settled();

    expect(post).toHaveBeenCalledTimes(1);
    expect(documents.infoOf(HEADER)).toEqual(HEADER_INFO);
  });

  it("takes no answer once disposed", async () => {
    const { caller } = callerAnswering(answeringWith(HEADER_INFO));
    const documents = createDocuments({ callerOf: () => caller, getLocale: () => "en" });
    documents.want([HEADER]);

    documents.dispose();
    await settled();

    expect(documents.infoOf(HEADER)).toBeUndefined();
  });
});

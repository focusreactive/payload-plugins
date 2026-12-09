import { describe, expect, it, vi } from "vitest";

import type { ViewDocumentsQuery } from "../../../../types/wire/ViewDocuments.js";
import { createRequest } from "../../../shared/api/createRequest.js";
import { HttpCollectionDocumentsRepository } from "../api/HttpCollectionDocumentsRepository.js";
import {
  CONTRACT_DOCUMENTS,
  CONTRACT_LIMIT,
  describeCollectionDocumentsContract,
} from "./CollectionDocumentsRepository.contract.js";
import { InMemoryCollectionDocumentsRepository } from "./InMemoryCollectionDocumentsRepository.fixture.js";

type Fetch = typeof globalThis.fetch;

const PLUGIN = "/translator";
const REST = "/api";

const urlOf = (input: Parameters<Fetch>[0]) => new URL(String(input), "http://admin.test");

const repositoryOver = (fetch: Fetch) =>
  new HttpCollectionDocumentsRepository({
    plugin: createRequest({ baseURL: PLUGIN, fetch }),
    payloadRest: createRequest({ baseURL: REST, fetch }),
  });

function serverOf(fixture: InMemoryCollectionDocumentsRepository): Fetch {
  return async (input, init) => {
    const url = urlOf(input);
    if (url.pathname.startsWith(`${PLUGIN}/view-documents/`)) {
      const collection = decodeURIComponent(url.pathname.split("/").pop() ?? "");
      const query: ViewDocumentsQuery = JSON.parse(String(init?.body));
      const view = await fixture.matching({
        collection,
        query,
        signal: init?.signal ?? undefined,
      });
      return Response.json({ data: view });
    }
    const collection = url.pathname.slice(`${REST}/`.length);
    const where: { id: { in: string[] } } = JSON.parse(url.searchParams.get("where") ?? "{}");
    const found = await fixture.titles({
      collection,
      ids: where.id.in,
      locale: "en",
      titleField: "title",
    });
    return Response.json({
      docs: [...found].map(([id, title]) => ({
        id: /^\d+$/u.test(id) ? Number(id) : id,
        title: title ?? "",
      })),
    });
  };
}

describeCollectionDocumentsContract("http over a server made of the fixture", (held, limit) => ({
  repository: repositoryOver(serverOf(new InMemoryCollectionDocumentsRepository(held, limit))),
}));

const answering = (body: unknown, status = 200) =>
  vi.fn<Fetch>(async () => Response.json(body, { status }));

describe("matching over the plugin's route", () => {
  it("posts the list's raw query to the collection's route, and passes the signal on", async () => {
    const fetch = answering({ data: { total: 0, docs: [] } });
    const signal = new AbortController().signal;
    const query = {
      where: { title: { like: "fest" } },
      search: "f",
      sort: "-title",
      page: 2,
      limit: 10,
      locale: "de",
    };

    await repositoryOver(fetch).matching({ collection: "pages", query, signal });

    const [input, init] = fetch.mock.calls[0] ?? [];
    expect(urlOf(input ?? "").pathname).toBe("/translator/view-documents/pages");
    expect(init?.method).toBe("POST");
    expect(JSON.parse(String(init?.body))).toEqual(query);
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it("rejects when an abort fires while the server has not answered", async () => {
    const fixture = new InMemoryCollectionDocumentsRepository(CONTRACT_DOCUMENTS, CONTRACT_LIMIT);
    fixture.holdNextMatching();
    const controller = new AbortController();
    const pending = repositoryOver(serverOf(fixture)).matching({
      collection: "pages",
      query: { locale: "en" },
      signal: controller.signal,
    });

    controller.abort();

    await expect(pending).rejects.toBeDefined();
  });

  it.each([
    ["a total that is not a number", { data: { total: "3", docs: null } }],
    ["documents without a title field", { data: { total: 1, docs: [{ id: "1" }] } }],
    ["no data member", { total: 1, docs: null }],
    ["an id that is a number", { data: { total: 1, docs: [{ id: 1, title: "A" }] } }],
  ])("refuses an answer with %s", async (_name, body) => {
    await expect(
      repositoryOver(answering(body)).matching({ collection: "pages", query: { locale: "en" } })
    ).rejects.toBeDefined();
  });

  it("rejects when the server answers an error", async () => {
    await expect(
      repositoryOver(answering({ message: "down" }, 500)).matching({
        collection: "pages",
        query: { locale: "en" },
      })
    ).rejects.toBeDefined();
  });
});

describe("titles over Payload's REST", () => {
  const titles = (fetch: Fetch, ids: readonly string[] = ["1", "2"]) =>
    repositoryOver(fetch).titles({ collection: "pages", ids, locale: "de", titleField: "title" });

  it("reads the latest drafts with no fallback locale, only the id and the title field", async () => {
    const fetch = answering({ docs: [] });

    await titles(fetch);

    const url = urlOf(fetch.mock.calls[0]?.[0] ?? "");
    expect(url.pathname).toBe("/api/pages");
    expect(url.searchParams.get("draft")).toBe("true");
    expect(url.searchParams.get("fallback-locale")).toBe("none");
    expect(url.searchParams.get("locale")).toBe("de");
    expect(url.searchParams.get("depth")).toBe("0");
    expect(url.searchParams.get("pagination")).toBe("false");
    expect(url.searchParams.get("select[title]")).toBe("true");
    expect(JSON.parse(url.searchParams.get("where") ?? "")).toEqual({ id: { in: ["1", "2"] } });
  });

  it("answers ids as text, and a title that is not a non-empty string as null", async () => {
    const found = await titles(
      answering({
        docs: [{ id: 1, title: "One" }, { id: "b", title: "" }, { id: 3, title: 7 }, { id: 4 }],
      })
    );

    expect(found).toEqual(
      new Map([
        ["1", "One"],
        ["b", null],
        ["3", null],
        ["4", null],
      ])
    );
  });

  it("sends no request for no ids", async () => {
    const fetch = answering({ docs: [] });

    await titles(fetch, []);

    expect(fetch).not.toHaveBeenCalled();
  });

  it("refuses an answer that has no list of documents", async () => {
    await expect(titles(answering({ docs: "none" }))).rejects.toBeDefined();
  });
});

import { describe, expect, it } from "vitest";

import type { DocumentAddress } from "../../document-address/index.js";
import { admitWork } from "../admitWork.js";

const document = (id: string, collection = "posts"): DocumentAddress => ({
  kind: "collection",
  collection,
  id,
});
const aGlobal = (global: string): DocumentAddress => ({ kind: "global", global });

const work = (id: string, targetLng: string, collection = "posts") => ({
  document: document(id, collection),
  targetLng,
});

const run = (id: string, collection = "posts") => ({ document: document(id, collection) });

const idsOf = (documents: readonly { document: DocumentAddress }[]) =>
  documents.map((item) => (item.document.kind === "collection" ? item.document.id : "global"));

describe("one run per document at a time", () => {
  it("admits work for a document nothing is translating", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [work("d1", "de")],
      inFlight: [],
    });

    expect(idsOf(admitted)).toEqual(["d1"]);
    expect(busyDocuments).toEqual([]);
  });

  it("turns away work for a document with a run still under way", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [work("d1", "de")],
      inFlight: [run("d1")],
    });

    expect(admitted).toEqual([]);
    expect(busyDocuments).toEqual([document("d1")]);
  });

  it("turns a document away for a locale the live run does not cover", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [work("d1", "fr")],
      inFlight: [run("d1")],
    });

    expect(admitted, "a second run would put the first run's locales back as they were").toEqual(
      []
    );
    expect(busyDocuments).toEqual([document("d1")]);
  });

  it("names a busy document once, however many locales were asked for it", () => {
    const { busyDocuments } = admitWork({
      work: [work("d1", "de"), work("d1", "fr"), work("d1", "es")],
      inFlight: [run("d1")],
    });

    expect(busyDocuments).toEqual([document("d1")]);
  });

  it("admits a free document alongside a busy one in the same request", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [work("busy", "de"), work("free", "de")],
      inFlight: [run("busy")],
    });

    expect(idsOf(admitted)).toEqual(["free"]);
    expect(busyDocuments).toEqual([document("busy")]);
  });

  it("frees a document once its runs have settled, whatever they did", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [work("d1", "de")],
      inFlight: [],
    });

    expect(admitted, "the caller passes only unsettled runs; history is not liveness").toHaveLength(
      1
    );
    expect(busyDocuments).toEqual([]);
  });

  it("keeps two collections apart when they hold the same document id", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [work("shared", "de", "posts"), work("shared", "de", "pages")],
      inFlight: [run("shared", "pages")],
    });

    expect(admitted.map((item) => item.document)).toEqual([document("shared", "posts")]);
    expect(busyDocuments).toEqual([document("shared", "pages")]);
  });

  it("admits everything when nothing is under way", () => {
    const { admitted } = admitWork({
      work: [work("d1", "de"), work("d2", "fr")],
      inFlight: [],
    });

    expect(admitted).toHaveLength(2);
  });

  it("does not let two documents of one collection block each other", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [work("a", "de"), work("b", "de")],
      inFlight: [run("a")],
    });

    expect(idsOf(admitted)).toEqual(["b"]);
    expect(busyDocuments).toEqual([document("a")]);
  });
});

describe("one run per global at a time", () => {
  it("turns away a second run on a global with one under way", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [{ document: aGlobal("header"), targetLng: "de" }],
      inFlight: [{ document: aGlobal("header") }],
    });

    expect(admitted).toEqual([]);
    expect(busyDocuments).toEqual([aGlobal("header")]);
  });

  it("does not let a global in flight block a collection document of the same slug", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [work("h1", "de", "header")],
      inFlight: [{ document: aGlobal("header") }],
    });

    expect(admitted).toHaveLength(1);
    expect(busyDocuments).toEqual([]);
  });

  it("does not let a collection document in flight block the global of the same slug", () => {
    const { admitted, busyDocuments } = admitWork({
      work: [{ document: aGlobal("header"), targetLng: "de" }],
      inFlight: [run("global", "header")],
    });

    expect(admitted).toHaveLength(1);
    expect(busyDocuments).toEqual([]);
  });
});

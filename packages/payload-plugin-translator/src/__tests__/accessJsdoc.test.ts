import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf-8");

const translatorAccess = read("../types/TranslatorAccess.types.ts");
const documentAccess = read("../types/DocumentTranslationAccess.types.ts");
const factory = read("../composition/modules/documentTranslation.ts");
const plugin = read("../plugin.ts");

const flat = (text: string): string => text.replace(/\n\s*\*?\s*/gu, " ");

describe("TranslatorAccess says it answers one right", () => {
  const docblock = flat(translatorAccess.slice(translatorAccess.indexOf("The one right")));

  it("names translate as the single right", () => {
    expect(docblock).toContain("`translate`");
  });

  it("says every built-in route and control asks it except enqueue-list", () => {
    expect(docblock).toContain("Every built-in route and control asks it, except `enqueue-list`");
  });

  it("says the other three are answered at documentTranslation({ access })", () => {
    expect(docblock).toContain("`translateInBulk`, `publish` and `manageJobs`");
    expect(docblock).toContain("`documentTranslation({ access })`");
  });

  it("says a right is asked when the request is made, not when queued work runs", () => {
    expect(docblock).toContain("asked when the request is made, not when queued work runs");
  });
});

describe("DocumentTranslationAccess says what each right is asked for", () => {
  const docblock = flat(documentAccess);

  it.each([
    ["translateInBulk", "Queueing a list of documents"],
    ["publish", "Publishing what a run saved"],
    ["manageJobs", "Cancelling or starting work someone else queued"],
  ])("%s", (right, sentence) => {
    expect(docblock).toContain(sentence);
    expect(documentAccess).toContain(`${right}: TranslatorGate`);
  });

  it("says all three are required and have no default", () => {
    expect(docblock).toContain("All three are required and none has a default");
  });

  it("says a right is asked when the request is made, not when queued work runs", () => {
    expect(docblock).toContain("asked when the request is made, not when queued work runs");
  });
});

describe("documentTranslation and translatorPlugin show the shape", () => {
  it("documentTranslation says its access is required", () => {
    expect(flat(factory)).toContain("`access` is required and has no default");
  });

  it("the access field names the one-key record and the factory", () => {
    expect(flat(plugin)).toContain("the one right this plugin answers, `translate`");
    expect(flat(plugin)).toContain("`documentTranslation({ access })`");
  });

  it("the example shows the one-key record and the factory call", () => {
    expect(plugin).toContain("access: { translate: fromThePanel(isStaff) },");
    expect(plugin).toContain("documentTranslation({");
    expect(plugin).toContain("translateInBulk: fromThePanel(isEditor),");
  });
});

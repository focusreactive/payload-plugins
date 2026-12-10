import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string): string => readFileSync(new URL(path, import.meta.url), "utf-8");

const flat = (text: string): string => text.replace(/\n\s*\*?\s*/gu, " ");

const runnerTypes = flat(read("../server/modules/task-runner/types.ts"));
const runnerInterface = flat(read("../server/modules/task-runner/TaskRunner.interface.ts"));
const providerInterface = flat(
  read("../core/domain/translation-providers/TranslationProvider.interface.ts")
);
const askModel = flat(read("../translation-providers/shared/AskModel.provider.ts"));
const askOpenAI = flat(read("../translation-providers/openai/askOpenAI.ts"));
const lifecycle = flat(read("../server/modules/lifecycle/types.ts"));
const access = flat(read("../types/TranslatorAccess.types.ts"));
const root = read("../index.ts");
const pluginSource = read("../plugin.ts");
const withAutoTranslateSource = read("../auto-translate-config.ts");
const plugin = flat(pluginSource);

describe("the published JSDoc states these facts", () => {
  it("1. a handle may cover a locale list or one locale, and callers compare and hand it back", () => {
    expect(runnerTypes).toContain(
      "One handle may cover a document's whole locale list or a single locale"
    );
    expect(runnerTypes).toContain("it compares handles and hands them back");
    expect(runnerInterface).toContain(
      "One handle may cover a document's locale list or one locale"
    );
  });

  it("2. a runner forwards TaskEvent and RunResult and never switches over them", () => {
    expect(runnerTypes).toContain(
      "A runner forwards a `TaskEvent` to `report` and never switches over it"
    );
    expect(runnerTypes).toContain("A runner forwards it and never switches over it");
  });

  it("3. enqueue's scope only joins the transaction", () => {
    expect(runnerInterface).toContain(
      "`scope` only joins the reads and writes this makes to the caller's transaction"
    );
    expect(runnerInterface).toContain("It does not say who asked or what was asked");
  });

  it("4. a failure's contract is its code, and the rewrap rule is gone", () => {
    expect(providerInterface).toContain("The contract of a failure is its `code`");
    expect(providerInterface).not.toContain("re-wrapped");
  });

  it.each([
    ["no-content", "the reply held nothing to read"],
    ["unparseable-reply", "the reply was not the JSON asked for"],
    [
      "key-set-mismatch",
      "the call's values stay in the source language, and the run goes on while at least one other call",
    ],
    ["transport", "the model or the network could not be reached"],
    ["config", "the provider is set up wrongly"],
  ])("5. %s has its line", (code, sentence) => {
    expect(providerInterface).toContain(`\`${code}\`:`);
    expect(providerInterface).toContain(sentence);
  });

  it("6. ModelRequest.userContent is opaque and sent as it is", () => {
    expect(askModel).toContain("send it as it is");
    expect(askModel).toContain("`userContent` is opaque");
  });

  it("7. OpenAIParams says what it types and that the rest is the host's", () => {
    expect(askOpenAI).toContain("`model` and four sampling parameters");
    expect(askOpenAI).toContain("is the host's own and does not compile here");
  });

  it("8. the lifecycle callbacks state when and for whom they fire", () => {
    expect(lifecycle).toContain(
      "`error` carries `code`; any other `error` is a plugin or Payload failure"
    );
    expect(lifecycle).toContain("including one with a partial or empty result");
    expect(lifecycle).toContain("`onQueued` is not always followed by an ending");
    expect(lifecycle).toContain("a queue failure on Payload Jobs");
    expect(lifecycle).toContain("a run record pruned before its locale settles");
    expect(lifecycle).toContain(
      "fire before the caller's transaction commits, in the request or in a job worker"
    );
    expect(lifecycle).toContain("a slow callback blocks the run");
    expect(lifecycle).toContain("The run's record is settled, not deleted");
  });

  it("9. TranslatorChannel says session is not the panel and mcp does not reach the routes", () => {
    expect(access).toContain("`session` does not mean the panel");
    expect(access).toContain("Pair it with a collection or role check");
    expect(access).toContain("`mcp` does not reach the plugin's routes today");
  });

  it("10. the root names no JSDoc that calls two runner types enough", () => {
    expect(flat(root)).not.toContain("must name these two");
    expect(flat(root)).not.toContain("so it must name");
  });

  it("11. `globals` says what a listed global gets, the migration it needs on SQL, and the version", () => {
    expect(plugin).toContain(
      "each one gets the translation panel, its own routes and its own run history"
    );
    expect(plugin).toContain(
      "a global with localized lists or blocks gains a `translator_kit_source` column"
    );
    expect(plugin).toContain("payload migrate:create");
    expect(plugin).toMatch(/globals\?: GlobalConfig\[\]/u);
    expect(pluginSource).toMatch(/@since 2\.0\.0\s*\*\/\s*globals\?: GlobalConfig/u);
  });

  it("12. `withAutoTranslate` says it takes a global, and since which version", () => {
    expect(flat(withAutoTranslateSource)).toContain("a collection or a global");
    expect(withAutoTranslateSource).toMatch(
      /@since 0\.9\.0 for a collection, 2\.0\.0 for a global/u
    );
  });
});

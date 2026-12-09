import { describe, expectTypeOf, it } from "vitest";

import type {
  PayloadJobsRunnerOptions,
  SystemPromptContext,
  TranslationTask,
  createPayloadJobsRunner,
} from "@focus-reactive/payload-plugin-translator";
import type {
  AuthorisedWork,
  EnqueueAssignment,
  RequestScope,
  RunnerCapabilities,
  TaskEvent,
} from "@focus-reactive/payload-plugin-translator/runner";

type Keys<T> = Exclude<keyof T, symbol>;

describe("what a runner is shown", () => {
  it("is four readonly fields of the work, and nothing the request asked", () => {
    expectTypeOf<Keys<AuthorisedWork>>().toEqualTypeOf<
      "collectionSlug" | "collectionId" | "sourceLng" | "targetLng"
    >();
    expectTypeOf<Readonly<Pick<AuthorisedWork, Keys<AuthorisedWork>>>>().toEqualTypeOf<
      Pick<AuthorisedWork, Keys<AuthorisedWork>>
    >();
  });

  it("cannot be written to or widened by a runner", () => {
    const work = {} as AuthorisedWork;

    // @ts-expect-error the work is read, not edited
    work.targetLng = "fr";
    // @ts-expect-error what the request asked stays with the plugin
    void work.lists;
    // @ts-expect-error what the request asked stays with the plugin
    void work.filters;
    // @ts-expect-error when the run starts is the plugin's to read
    void work.waitUntil;
  });

  it("answers an enqueue with the work and its handle, and nothing else", () => {
    expectTypeOf<Keys<EnqueueAssignment>>().toEqualTypeOf<"work" | "handle">();
    expectTypeOf<EnqueueAssignment["work"]>().toEqualTypeOf<AuthorisedWork>();
  });

  it("lets a runner declare nothing, which means it can do nothing beyond accepting work", () => {
    expectTypeOf<Record<never, never>>().toExtend<RunnerCapabilities>();
  });

  it("carries only the transaction in the scope", () => {
    expectTypeOf<Keys<RequestScope>>().toEqualTypeOf<"transactionID">();
  });

  it("hands the plugin the work itself when a locale is queued", () => {
    expectTypeOf<Extract<TaskEvent, { state: "queued" }>["work"]>().toEqualTypeOf<AuthorisedWork>();
  });
});

describe("what a host is shown", () => {
  it("names the run of a locale in every callback", () => {
    expectTypeOf<TranslationTask["handle"]>().toEqualTypeOf<string>();
  });

  it("has no option naming the jobs collection", () => {
    type Options = NonNullable<Parameters<typeof createPayloadJobsRunner>[0]>;
    expectTypeOf<Options>().toEqualTypeOf<PayloadJobsRunnerOptions>();
    // @ts-expect-error Payload keeps its jobs in one collection, so there is nothing to name
    const options: Options = { jobsCollection: "x" };
    void options;
  });

  it("spells the locale pair one way in the prompt context", () => {
    expectTypeOf<Keys<SystemPromptContext>>().toEqualTypeOf<
      "sourceLng" | "targetLng" | "defaultPrompt" | "document"
    >();
  });
});

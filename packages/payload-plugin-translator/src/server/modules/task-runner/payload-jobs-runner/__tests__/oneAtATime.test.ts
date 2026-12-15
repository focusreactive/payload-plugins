import { describe, it, expect, expectTypeOf, vi } from "vitest";
import type { Config } from "payload";
import { TranslatorConfigError } from "../../../../../core/errors/index.js";
import { createPayloadJobsRunner } from "../PayloadJobsRunnerProvider.js";
import type { PayloadJobsRunnerOptions } from "../config.js";
import type { TaskRunnerContext } from "../../TaskRunnerProvider.interface.js";

const context: TaskRunnerContext = {
  handler: vi.fn(),
  report: vi.fn().mockResolvedValue(undefined),
};

type JobsConfig = { enableConcurrencyControl?: boolean };

const build = (options: PayloadJobsRunnerOptions, jobs: JobsConfig = {}) => {
  const config = { jobs: { ...jobs } } as unknown as Config;
  return createPayloadJobsRunner(options).configure(context)(config);
};

const workflowOf = (config: Config) => {
  return config.jobs!.workflows![0] as Record<string, unknown>;
};
const taskOf = (config: Config) => {
  return config.jobs!.tasks![0] as Record<string, unknown>;
};

type Key = (args: { input: unknown; queue: string }) => string;
const keyOf = (config: Config, queue: string) => {
  return (workflowOf(config).concurrency as { key: Key }).key({ input: {}, queue });
};

describe("oneAtATime", () => {
  it("is an optional boolean option", () => {
    expectTypeOf<PayloadJobsRunnerOptions["oneAtATime"]>().toEqualTypeOf<boolean | undefined>();
  });

  describe("off", () => {
    it("registers a workflow with no concurrency when unset", () => {
      expect("concurrency" in workflowOf(build({}))).toBe(false);
    });

    it("registers a workflow with no concurrency when false", () => {
      expect("concurrency" in workflowOf(build({ oneAtATime: false }))).toBe(false);
    });

    it("does not throw and does not write the host flag when the flag is unset", () => {
      const config = build({ oneAtATime: false });
      expect("enableConcurrencyControl" in config.jobs!).toBe(false);
    });
  });

  describe("on, host flag true", () => {
    const on = (options: PayloadJobsRunnerOptions = {}) => {
      return build({ oneAtATime: true, ...options }, { enableConcurrencyControl: true });
    };

    it("makes the workflow exclusive", () => {
      const concurrency = workflowOf(on()).concurrency as { exclusive: boolean };
      expect(concurrency.exclusive).toBe(true);
    });

    it("keys the workflow by the default queue name", () => {
      expect(keyOf(on(), "translations")).toBe("translations");
    });

    it("keys the workflow by a custom queue name", () => {
      expect(keyOf(on({ queueName: "docs" }), "docs")).toBe("docs");
    });

    it("keys by the configured queue even when payload passes another", () => {
      expect(keyOf(on({ queueName: "docs" }), "other")).toBe("docs");
    });

    it("leaves the per-locale task without concurrency", () => {
      expect("concurrency" in taskOf(on())).toBe(false);
    });

    it("leaves the host flag true", () => {
      expect(on().jobs!.enableConcurrencyControl).toBe(true);
    });
  });

  describe("on, host flag not true", () => {
    it("throws a TranslatorConfigError when the flag is unset", () => {
      expect(() => build({ oneAtATime: true })).toThrow(TranslatorConfigError);
    });

    it("throws a TranslatorConfigError when the flag is false", () => {
      expect(() => build({ oneAtATime: true }, { enableConcurrencyControl: false })).toThrow(
        TranslatorConfigError
      );
    });

    it("names the flag and its migration in the message", () => {
      expect(() => build({ oneAtATime: true })).toThrow(/enableConcurrencyControl/u);
      expect(() => build({ oneAtATime: true })).toThrow(/migration/u);
    });

    it("throws also when no jobs config exists yet", () => {
      const config = {} as unknown as Config;
      expect(() =>
        createPayloadJobsRunner({ oneAtATime: true }).configure(context)(config)
      ).toThrow(TranslatorConfigError);
    });
  });
});

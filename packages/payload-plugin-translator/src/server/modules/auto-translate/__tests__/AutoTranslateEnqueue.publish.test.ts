import { beforeEach, describe, expect, it, vi } from "vitest";

import type { TranslatorGate } from "../../../../types/TranslatorAccess.types.js";
import { asAsked } from "../../../features/enqueue-translation/__tests__/asAsked.js";
import type { AuthorisedWork } from "../../../shared/access/authorised.js";
import { granting } from "./fixtures/saveRuntime.js";
import { saveArgs, saveHook } from "./fixtures/saveHook.js";

const verdicts: Array<[string, TranslatorGate | undefined, boolean]> = [
  ["granted", granting, true],
  ["refused", () => false, false],
  ["threw", () => Promise.reject(new Error("no")), false],
  ["timed out", () => new Promise<boolean>(() => undefined), false],
  ["undefined", undefined, false],
];

const publishFlagsOf = (enqueue: ReturnType<typeof vi.fn>) => {
  const [work] = enqueue.mock.calls[0] as [AuthorisedWork[]];
  return asAsked(work).map((task) => task.publishOnTranslation);
};

describe("the stored publish decision is true exactly when the saver was granted publish", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  describe.each([["layered"], ["single-layer"]] as const)("in a %s collection", (world) => {
    it.each(verdicts)("a publish asked with a %s verdict", async (_name, publish, stored) => {
      const { hook, enqueue } = saveHook({ gates: { translate: granting, publish } });

      const saved = hook(saveArgs({ world }));
      await vi.advanceTimersByTimeAsync(5000);
      await saved;

      expect(publishFlagsOf(enqueue)).toEqual([stored, stored]);
    });
  });

  it("ask order: a refused translate does not ask publish", async () => {
    const publish = vi.fn<TranslatorGate>(() => true);
    const { hook } = saveHook({ gates: { translate: () => false, publish } });

    await hook(saveArgs());

    expect(publish).not.toHaveBeenCalled();
  });

  it("ask order: a granted translate asks publish once", async () => {
    const publish = vi.fn<TranslatorGate>(() => true);
    const { hook } = saveHook({ gates: { translate: granting, publish } });

    await hook(saveArgs());

    expect(publish).toHaveBeenCalledTimes(1);
  });
});

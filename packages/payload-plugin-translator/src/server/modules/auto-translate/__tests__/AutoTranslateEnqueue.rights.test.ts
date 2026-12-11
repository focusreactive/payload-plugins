import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TranslatorGate } from "../../../../types/TranslatorAccess.types.js";
import type { AutoTranslateRuntime } from "../EnqueueAfterSave.types.js";
import { asAsked } from "../../../features/enqueue-translation/__tests__/asAsked.js";
import type { AuthorisedWork } from "../../../shared/access/authorised.js";
import { granting } from "./fixtures/saveRuntime.js";
import { logger, saveArgs, saveHook } from "./fixtures/saveHook.js";

const refusing: TranslatorGate = () => false;
const onlyStaff: TranslatorGate = ({ req }) => req.user?.collection === "users";
const throwing: TranslatorGate = () => {
  throw new Error("the host gate broke");
};

describe("the translate gate decides whether a save queues a run", () => {
  beforeEach(() => vi.clearAllMocks());

  it("translate gate: queues when it grants, nothing when it refuses, nothing when there is none", async () => {
    const granted = saveHook({ gates: { translate: granting, publish: granting } });
    await granted.hook(saveArgs());
    expect(granted.enqueue).toHaveBeenCalledTimes(1);

    const refused = saveHook({ gates: { translate: refusing, publish: granting } });
    await expect(refused.hook(saveArgs())).resolves.toBeDefined();
    expect(refused.enqueue).not.toHaveBeenCalled();

    const absent = saveHook({ gates: { translate: undefined, publish: granting } });
    await expect(absent.hook(saveArgs())).resolves.toBeDefined();
    expect(absent.enqueue).not.toHaveBeenCalled();
  });

  it("says why it queued nothing, once for the document", async () => {
    const { hook } = saveHook({ gates: { translate: refusing, publish: granting } });

    await hook(saveArgs());

    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: expect.stringContaining("`translate` gate") })
    );
  });

  it("gate request: asks with a request of its own, for the saver, without the save's transaction", async () => {
    const gate = vi.fn<TranslatorGate>(() => true);
    const { hook } = saveHook({ gates: { translate: gate, publish: granting } });

    await hook(saveArgs({ transactionID: "tx-5" }));

    expect(gate).toHaveBeenCalledTimes(1);
    const { req, channel } = gate.mock.calls[0]![0];
    expect(channel).toBe("session");
    expect(req.user).toMatchObject({ id: "anna", collection: "users", _strategy: "local-jwt" });
    expect(req).not.toHaveProperty("transactionID");
    expect(req.context).toEqual({});
    expect(req).not.toHaveProperty("body");
    expect(req).not.toHaveProperty("query");
  });

  it("nobody: a save with no user queues nothing, asks nothing and says so once", async () => {
    const gate = vi.fn<TranslatorGate>(() => true);
    const { hook, enqueue } = saveHook({ gates: { translate: gate, publish: gate } });

    await expect(hook(saveArgs({ user: null }))).resolves.toBeDefined();

    expect(enqueue).not.toHaveBeenCalled();
    expect(gate).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(1);
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ msg: expect.stringContaining("no user") })
    );
  });

  it("another auth collection: the gate reads the collection of the saver", async () => {
    const customer = { id: "c1", collection: "customers", _strategy: "local-jwt" };
    const staff = saveHook({ gates: { translate: onlyStaff, publish: granting } });
    const outsider = saveHook({ gates: { translate: onlyStaff, publish: granting } });

    await staff.hook(saveArgs());
    await outsider.hook(saveArgs({ user: customer }));

    expect(staff.enqueue).toHaveBeenCalledTimes(1);
    expect(outsider.enqueue).not.toHaveBeenCalled();
  });

  it("findByID user: a user with no collection is asked about, and recorded, as the one auth collection", async () => {
    const gate = vi.fn<TranslatorGate>(() => true);
    const { hook, enqueue } = saveHook({ gates: { translate: gate, publish: granting } });

    await hook(saveArgs({ user: { id: 7 }, authCollections: ["users"] }));

    expect(gate.mock.calls[0]![0].req.user?.collection).toBe("users");
    const [work] = enqueue.mock.calls[0] as [AuthorisedWork[]];
    expect(asAsked(work)[0]?.requester).toMatchObject({ userId: 7, userCollection: "users" });
  });

  it("findByID user: with two auth collections the same user cannot be named and nothing is queued", async () => {
    const gate = vi.fn<TranslatorGate>(() => true);
    const { hook, enqueue } = saveHook({ gates: { translate: gate, publish: gate } });

    await hook(saveArgs({ user: { id: 7 }, authCollections: ["admins", "editors"] }));

    expect(enqueue).not.toHaveBeenCalled();
    expect(gate).not.toHaveBeenCalled();
  });
});

describe("a refusal never fails the editor's save", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => vi.useRealTimers());

  const asked = async (gates: Parameters<typeof saveHook>[0]) => {
    const { hook, enqueue } = saveHook(gates);
    await expect(hook(saveArgs())).resolves.toBeDefined();
    expect(enqueue).not.toHaveBeenCalled();
  };

  it("never fails the save: a gate that throws is refused, with its cause logged once", async () => {
    await asked({ gates: { translate: throwing, publish: granting } });

    expect(logger.error).toHaveBeenCalledTimes(1);
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({ err: expect.objectContaining({ message: "the host gate broke" }) })
    );
  });

  it("never fails the save: a gate that rejects is refused", async () => {
    await asked({ gates: { translate: () => Promise.reject(new Error("no")), publish: granting } });
  });

  it("never fails the save: a gate that never answers is refused at the bound", async () => {
    vi.useFakeTimers();
    const { hook, enqueue } = saveHook({
      gates: { translate: () => new Promise<boolean>(() => undefined), publish: granting },
    });

    const saved = hook(saveArgs());
    await vi.advanceTimersByTimeAsync(5000);

    await expect(saved).resolves.toBeDefined();
    expect(enqueue).not.toHaveBeenCalled();
    expect(logger.error).toHaveBeenCalledWith(
      expect.objectContaining({
        err: expect.objectContaining({ message: expect.stringContaining("5000") }),
      })
    );
  });

  it("never fails the save: a request that cannot be built is refused", async () => {
    const broken = vi
      .fn<AutoTranslateRuntime["buildRequest"]>()
      .mockRejectedValue(new Error("no local request"));
    await asked({
      gates: { translate: granting, publish: granting },
      runtime: { buildRequest: broken },
    });
    expect(logger.error).toHaveBeenCalledTimes(1);
  });

  it("never fails the save: an actor that cannot be named queues nothing and logs no cause", async () => {
    const { hook, enqueue } = saveHook();

    await expect(
      hook(saveArgs({ user: { id: "x" }, authCollections: ["admins", "editors"] }))
    ).resolves.toBeDefined();

    expect(enqueue).not.toHaveBeenCalled();
    expect(logger.error).not.toHaveBeenCalled();
    expect(logger.warn).toHaveBeenCalledTimes(1);
  });
});

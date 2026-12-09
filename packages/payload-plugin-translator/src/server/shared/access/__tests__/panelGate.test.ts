import { afterEach, describe, expect, it, vi } from "vitest";
import type { PayloadRequest } from "payload";

import type { TranslatorGate } from "../../../../types/TranslatorAccess.types.js";
import { holdsGateInPanel } from "../panelGate.js";
import { collaboratorsWith, newRequestScope, payloadWith } from "./panelDoubles.js";

const panel = () => ({ headers: new Headers(), payload: payloadWith() });

const lateGate = (answer: unknown = true) =>
  vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 5));
    return answer;
  }) as unknown as TranslatorGate & ReturnType<typeof vi.fn>;

afterEach(() => vi.restoreAllMocks());

describe("the gate's answer in the panel", () => {
  it("is asked once for a slot and 20 cells under one right, however late it resolves", async () => {
    const { collaborators } = collaboratorsWith();
    const gate = lateGate();

    const answers = await Promise.all(
      Array.from({ length: 21 }, () => holdsGateInPanel(gate, panel(), collaborators))
    );

    expect(answers.every((answer) => answer === true)).toBe(true);
    expect(gate).toHaveBeenCalledTimes(1);
  });

  it("is called with { req, channel } only, on a request built for that call", async () => {
    const { collaborators, built } = collaboratorsWith();
    const gate = lateGate();

    await holdsGateInPanel(gate, panel(), collaborators);

    const [args] = gate.mock.calls[0] as [Record<string, unknown>];
    expect(Object.keys(args).sort()).toEqual(["channel", "req"]);
    expect(args.channel).toBe("session");
    expect(args.req).toBe(built[0]?.req);
  });

  it("asks each distinct gate function once, and two scopes do not share", async () => {
    const { collaborators, buildRequest } = collaboratorsWith();
    const [one, two] = [lateGate(), lateGate()];

    await Promise.all([
      holdsGateInPanel(one, panel(), collaborators),
      holdsGateInPanel(two, panel(), collaborators),
      holdsGateInPanel(one, panel(), collaborators),
    ]);
    expect(buildRequest).toHaveBeenCalledTimes(2);

    const otherScope = { ...collaborators, scope: newRequestScope() };
    await holdsGateInPanel(one, panel(), otherScope);
    expect(one).toHaveBeenCalledTimes(2);
  });

  it("keeps a refusal too", async () => {
    const { collaborators } = collaboratorsWith();
    const gate = lateGate(false);

    expect(await holdsGateInPanel(gate, panel(), collaborators)).toBe(false);
    expect(await holdsGateInPanel(gate, panel(), collaborators)).toBe(false);
    expect(gate).toHaveBeenCalledTimes(1);
  });

  it("answers no, without asking the gate, when no one is signed in", async () => {
    const { collaborators } = collaboratorsWith({ user: null });
    const gate = lateGate();

    expect(await holdsGateInPanel(gate, panel(), collaborators)).toBe(false);
    expect(gate).not.toHaveBeenCalled();
  });

  it("answers no and logs once when the principal cannot be looked up", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { collaborators, authenticate } = collaboratorsWith();
    authenticate.mockRejectedValue(new Error("db down"));

    expect(await holdsGateInPanel(lateGate(), panel(), collaborators)).toBe(false);
    expect(error).toHaveBeenCalledTimes(1);
  });

  it("lets a navigation signal out", async () => {
    const { collaborators } = collaboratorsWith();
    const navigating = Object.assign(new Error("NEXT_REDIRECT"), { digest: "NEXT_REDIRECT" });
    const gate = vi.fn().mockRejectedValue(navigating) as unknown as TranslatorGate;

    await expect(holdsGateInPanel(gate, panel(), collaborators)).rejects.toBe(navigating);
  });

  it("gives two gate calls two requests, whose contexts are their own", async () => {
    const { collaborators } = collaboratorsWith();
    const seen: PayloadRequest[] = [];
    const recording = (): TranslatorGate => {
      return ({ req }) => {
        seen.push(req);
        return true;
      };
    };
    const record = recording();
    const other = recording();

    await holdsGateInPanel(record, panel(), collaborators);
    await holdsGateInPanel(other, panel(), collaborators);

    expect(seen[0]).not.toBe(seen[1]);
    expect(seen[0]?.context).not.toBe(seen[1]?.context);
  });
});

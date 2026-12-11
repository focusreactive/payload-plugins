import type { PayloadRequest } from "payload";

import { askGate } from "../../shared/access/askGate.js";
import type { GateVerdict } from "../../shared/access/AskGate.types.js";
import { channelOf } from "../../shared/access/channelOf.js";
import { memoised } from "../../shared/access/memoised.js";
import { panelRequest } from "../../shared/access/panelRequest.js";
import type { Requester } from "../../shared/payload/RequestScope.shapes.js";

import type { TranslatorGate } from "../../../types/TranslatorAccess.types.js";

import type { AutoTranslateRuntime, SaveRight } from "./EnqueueAfterSave.types.js";

const MOST_MS_A_GATE_MAY_TAKE = 5000;

const verdictsOfRequest = new WeakMap<object, Map<unknown, unknown>>();

const memoryOf = (req: PayloadRequest) => {
  return (): Map<unknown, unknown> => {
    // A bulk update of an upload collection gives each document its own proxy of `req`
    // (payload collections/operations/update.js, isolateObjectProperty); `req.headers` is shared by
    // them and, unlike `req.context`, never reused by a host across Local API calls.
    const owner: object = req.headers ?? req;
    const kept = verdictsOfRequest.get(owner);
    if (kept) return kept;
    const made = new Map<unknown, unknown>();
    verdictsOfRequest.set(owner, made);
    return made;
  };
};

const withinTheBound = async (answer: Promise<GateVerdict>): Promise<GateVerdict> => {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<GateVerdict>((resolve) => {
    const cause = new Error(
      `translator: the gate did not answer within ${MOST_MS_A_GATE_MAY_TAKE} ms`
    );
    timer = setTimeout(() => resolve({ kind: "threw", cause }), MOST_MS_A_GATE_MAY_TAKE);
  });
  try {
    return await Promise.race([answer, late]);
  } finally {
    clearTimeout(timer);
  }
};

async function verdictOf(
  { buildRequest }: AutoTranslateRuntime,
  gate: TranslatorGate,
  req: PayloadRequest,
  requester: Requester
): Promise<GateVerdict> {
  try {
    // a user a host strategy loads with `payload.findByID` carries no `collection`
    const userAsTheRunActs = { ...req.user, collection: requester.userCollection } as NonNullable<
      PayloadRequest["user"]
    >;
    const requestApartFromTheSave = await panelRequest(
      userAsTheRunActs,
      { headers: req.headers, payload: req.payload, i18n: req.i18n },
      { buildRequest }
    );
    return await withinTheBound(askGate(gate, requestApartFromTheSave));
  } catch (cause) {
    return { kind: "threw", cause };
  }
}

/**
 * Never throws: a gate that throws, answers late or cannot be asked counts as refused.
 */
export async function askAtSave(
  runtime: AutoTranslateRuntime,
  req: PayloadRequest,
  requester: Requester,
  right: SaveRight
): Promise<boolean> {
  const gate = runtime.gates[right];
  if (gate === undefined) return false;

  const key = `${right}:${requester.userCollection}:${requester.userId}`;
  const verdict = await memoised(memoryOf(req), key, async () => {
    const answered = await verdictOf(runtime, gate, req, requester);
    if (answered.kind === "threw" || answered.kind === "navigationSignal") {
      req.payload.logger.error({
        err: answered.cause,
        right,
        channel: channelOf(req.user?._strategy),
        userId: String(requester.userId),
        userCollection: requester.userCollection,
        msg: `translator: the \`${right}\` gate failed at save time, so it counts as refused`,
      });
    }
    return answered;
  });
  return verdict.kind === "granted";
}

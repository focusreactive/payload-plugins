import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CollectionSlug, Endpoint, Field } from "payload";

import { resolveSettings } from "../../../../settings.js";
import type { CollectionSchemaMap } from "../../../../types/CollectionSchemaMap.js";
import type { DocumentTranslationState } from "../../../../types/wire/DocumentTranslationState.js";
import { createTranslationRoutes } from "../../../features/createTranslationRoutes.js";
import {
  QUEUED_RUN_BY,
  cancelRequestFor,
  readRequestFor,
  runsStoreOf,
} from "../../../features/get-document-state/__tests__/documentReadDoubles.js";
import { checksGranted, served } from "../../../features/__tests__/served.js";

import { RUN_CASES, SIGNED_IN } from "./runCases.js";

vi.mock("../refusedTargets.js", () => ({
  refusedTargets: vi.fn().mockResolvedValue(new Set<string>()),
}));

const { refusedTargets } = await import("../refusedTargets.js");

const posts = "posts" as CollectionSlug;
const schemaMap = new Map([
  [posts, [{ name: "title", type: "text", localized: true }] as Field[]],
]) as CollectionSchemaMap;

const endpointsFor = (rows: Parameters<typeof runsStoreOf>[0], manageJobs: boolean): Endpoint[] => {
  const runner = {
    enqueue: vi.fn(),
    stop: vi.fn(),
    run: vi.fn().mockResolvedValue({ success: true }),
  };
  return served(
    createTranslationRoutes({
      taskRunnerFactory: {
        create: vi.fn().mockReturnValue(runner),
        capabilities: { stop: true, run: true },
        report: vi.fn(),
      },
      runRecordStoreFactory: runsStoreOf(rows),
      managed: { collections: new Set([posts]), globals: new Set() },
      schemaMap,
      state: { fingerprintOf: () => null },
      canHoldText: () => true,
      holdsText: () => true,
      checks: { ...checksGranted, mayManageJobs: async () => manageJobs },
      settings: resolveSettings({}),
    })
  );
};

const endpointAt = (endpoints: Endpoint[], method: string, pathStart: string): Endpoint => {
  const found = endpoints.find(
    (endpoint) => endpoint.method === method && endpoint.path.includes(pathStart)
  );
  if (!found) throw new Error(`no ${method} endpoint for ${pathStart}`);
  return found;
};

const cancelRefused = async (answer: Response): Promise<boolean> => {
  if (answer.status === 403) return true;
  if (answer.status === 204) return false;
  const { data } = (await answer.json()) as { data: { refused: string[] } };
  return data.refused.length > 0;
};

describe("the document read and the routes answer the same about a live run", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(RUN_CASES)("agree on $name", async (theCase) => {
    vi.mocked(refusedTargets).mockResolvedValue(
      new Set(theCase.mayUpdateDocument ? [] : ["doc-1"])
    );
    const endpoints = endpointsFor([QUEUED_RUN_BY(theCase.requester)], theCase.manageJobs);

    const read = await endpointAt(endpoints, "get", "/document-state/").handler(
      readRequestFor(SIGNED_IN)
    );
    const run = await endpointAt(endpoints, "post", "/run/").handler(readRequestFor(SIGNED_IN));
    const cancel = await endpointAt(endpoints, "delete", "/cancel").handler(
      cancelRequestFor(SIGNED_IN)
    );
    const state = ((await read.json()) as { data: DocumentTranslationState }).data;

    expect(state.run?.may).toEqual(theCase.may);
    expect(run.status !== 403).toBe(theCase.may.run);
    expect(await cancelRefused(cancel)).toBe(!theCase.may.cancel);
  });
});

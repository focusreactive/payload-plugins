import { vi } from "vitest";
import type { Payload } from "payload";

type Api =
  | "findByID"
  | "find"
  | "findVersions"
  | "update"
  | "findGlobal"
  | "findGlobalVersions"
  | "updateGlobal";

export type Call = { api: Api; args: Record<string, unknown> };

const VERSIONS = { drafts: true } as const;

/**
 * A Payload that holds a collection `header` and a global `header` at once and writes down which
 * of its Local API calls was made with which arguments.
 */
export function payloadWithBoth(
  answers: Partial<Record<Api, unknown>> = {},
  registered: { collection?: boolean; global?: boolean } = {}
) {
  const calls: Call[] = [];
  const api = (name: Api) =>
    vi.fn(async (args: Record<string, unknown>) => {
      calls.push({ api: name, args });
      return name in answers ? answers[name] : {};
    });

  const payload = {
    collections:
      registered.collection === false
        ? {}
        : { header: { config: { slug: "header", versions: VERSIONS } } },
    globals: {
      config: registered.global === false ? [] : [{ slug: "header", versions: VERSIONS }],
    },
    findByID: api("findByID"),
    find: api("find"),
    findVersions: api("findVersions"),
    update: api("update"),
    findGlobal: api("findGlobal"),
    findGlobalVersions: api("findGlobalVersions"),
    updateGlobal: api("updateGlobal"),
  } as unknown as Payload;

  const called = (name: Api) => calls.filter((call) => call.api === name);
  return { payload, calls, called };
}

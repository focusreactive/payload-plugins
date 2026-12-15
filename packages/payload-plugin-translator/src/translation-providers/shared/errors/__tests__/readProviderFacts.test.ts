import { APIConnectionTimeoutError } from "openai";
import { describe, expect, it } from "vitest";

import { readProviderFacts } from "../readProviderFacts.js";

const withProps = (props: Record<string, unknown>, name = "Error"): Error =>
  Object.assign(new Error("vendor text sk-proj-abc"), { name }, props);

describe("readProviderFacts", () => {
  it("reads a numeric status", () => {
    expect(readProviderFacts(withProps({ status: 429 }))).toEqual({ status: 429 });
  });

  it("ignores a status that is not a number", () => {
    expect(readProviderFacts(withProps({ status: "429" }))).toEqual({});
  });

  it("reads the request id from request_id", () => {
    expect(readProviderFacts(withProps({ request_id: "req_1" }))).toEqual({ requestId: "req_1" });
  });

  it("reads the request id from an x-request-id header held as a plain object", () => {
    const error = withProps({ headers: { "x-request-id": "req_2" } });
    expect(readProviderFacts(error)).toEqual({ requestId: "req_2" });
  });

  it("reads the request id from an x-request-id header held as a Headers", () => {
    const error = withProps({ headers: new Headers({ "x-request-id": "req_3" }) });
    expect(readProviderFacts(error)).toEqual({ requestId: "req_3" });
  });

  it("prefers request_id over the header", () => {
    const error = withProps({ request_id: "req_a", headers: { "x-request-id": "req_b" } });
    expect(readProviderFacts(error).requestId).toBe("req_a");
  });

  it.each([
    ["the SDK's timeout class", withProps({}, "APIConnectionTimeoutError")],
    ["ETIMEDOUT", withProps({ code: "ETIMEDOUT" })],
    ["ECONNABORTED", withProps({ code: "ECONNABORTED" })],
    ["an AbortError", withProps({}, "AbortError")],
    ["the SDK's own timeout error", new APIConnectionTimeoutError()],
  ])("reads %s as a timeout", (_label, error) => {
    expect(readProviderFacts(error)).toEqual({ timedOut: true });
  });

  it.each([
    ["ECONNRESET", withProps({ code: "ECONNRESET" })],
    ["a message that says timeout", new Error("the request timed out")],
    ["a plain error", new Error("boom")],
  ])("does not read %s as a timeout", (_label, error) => {
    expect(readProviderFacts(error)).toEqual({});
  });

  it("reads the three facts together", () => {
    const error = withProps({ status: 504, request_id: "req_4", code: "ETIMEDOUT" });
    expect(readProviderFacts(error)).toEqual({ status: 504, requestId: "req_4", timedOut: true });
  });

  it("never carries the message", () => {
    const facts = readProviderFacts(withProps({ status: 401 }));
    expect(JSON.stringify(facts)).not.toContain("sk-proj-abc");
  });

  it("gives {} for an error with a throwing getter on status", () => {
    const error = new Error("boom");
    Object.defineProperty(error, "status", {
      get() {
        throw new Error("getter");
      },
    });
    expect(readProviderFacts(error)).toEqual({});
  });

  it.each([null, undefined, "429", 429, true])("gives {} for %s", (value) => {
    expect(readProviderFacts(value)).toEqual({});
  });
});

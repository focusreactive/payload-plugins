import { APIConnectionTimeoutError } from "openai";
import { describe, expect, it } from "vitest";

import { readFailureReason } from "../../../../core/errors/failureReason.js";
import {
  GENERIC_TRANSLATION_ERROR,
  reasonText,
} from "../../../../server/shared/http/toClientErrorMessage.js";
import { TransportError, asTranslatorError } from "../index.js";

const SECRET = "401 Incorrect API key provided: sk-proj-abc123";

const failing = (props: Record<string, unknown>, name = "Error"): Error =>
  Object.assign(new Error(SECRET), { name }, props);

describe("asTranslatorError classifies by status and shape", () => {
  it.each([
    [429, "rate-limited"],
    [500, "service-error"],
    [503, "service-error"],
    [599, "service-error"],
  ])("reads status %i as %s", (status, reason) => {
    const wrapped = asTranslatorError(failing({ status }));

    expect(wrapped).toBeInstanceOf(TransportError);
    expect(readFailureReason(wrapped.message)).toBe(reason);
  });

  it.each([499, 600, 400, 401, 404])("leaves status %i unmarked", (status) => {
    expect(readFailureReason(asTranslatorError(failing({ status })).message)).toBeNull();
  });

  it.each([
    ["the SDK's timeout class", failing({}, "APIConnectionTimeoutError")],
    ["ETIMEDOUT", failing({ code: "ETIMEDOUT" })],
    ["an AbortError", failing({}, "AbortError")],
    ["the SDK's own timeout error", new APIConnectionTimeoutError()],
  ])("reads %s with no status as service-timed-out", (_label, error) => {
    const wrapped = asTranslatorError(error);

    expect(wrapped).toBeInstanceOf(TransportError);
    expect(readFailureReason(wrapped.message)).toBe("service-timed-out");
  });
});

describe("asTranslatorError leaves what it cannot classify generic", () => {
  it.each([
    ["a 401", failing({ status: 401 })],
    ["a 400", failing({ status: 400 })],
    ["a plain Error", new Error("boom")],
    ["a string", "just a string"],
    ["an object with nothing readable", { foo: "bar" }],
    ["a timeout shape that also has a status", failing({ status: 408, code: "ETIMEDOUT" })],
  ])("%s reads the generic text", (_label, thrown) => {
    const wrapped = asTranslatorError(thrown);

    expect(wrapped).toBeInstanceOf(TransportError);
    expect(readFailureReason(wrapped.message)).toBeNull();
    expect(reasonText(readFailureReason(wrapped.message))).toBe(GENERIC_TRANSLATION_ERROR);
  });
});

describe("asTranslatorError keeps the facts and the vendor's text apart", () => {
  it("puts the read facts on the error and the original on cause", () => {
    const original = failing({ status: 429, request_id: "req_9" });
    const wrapped = asTranslatorError(original);

    expect(wrapped.facts).toEqual({ status: 429, requestId: "req_9" });
    expect(wrapped.cause).toBe(original);
  });

  it("never carries the vendor's message, in the message or in the facts", () => {
    const wrapped = asTranslatorError(failing({ status: 429 }));

    expect(wrapped.message).not.toContain("sk-proj-");
    expect(JSON.stringify(wrapped.facts)).not.toContain("sk-proj-");
  });

  it("passes one of our own errors through unchanged", () => {
    const ours = new TransportError("x", { facts: { status: 429 } });
    expect(asTranslatorError(ours)).toBe(ours);
  });
});

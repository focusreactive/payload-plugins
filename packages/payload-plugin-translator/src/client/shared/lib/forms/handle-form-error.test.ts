import { FetchError } from "ofetch";
import { describe, expect, it, vi } from "vitest";

import { handleNextApiError } from "../errors/handleApiError.js";
import { handleFormError } from "./handle-form-error.js";

const { toastError } = vi.hoisted(() => ({ toastError: vi.fn() }));

vi.mock("@payloadcms/ui", () => ({ toast: { error: toastError } }));

const refusal = () => {
  const error = new FetchError("403 Forbidden");
  Object.assign(error, { statusCode: 403, data: { error: "Forbidden" } });
  return error;
};

const failureOf = async (run: () => Promise<unknown>) => {
  try {
    await run();
  } catch (error) {
    return error;
  }
  throw new Error("expected a failure");
};

describe("handleFormError", () => {
  it("shows a refused request to the user as a sentence, not as a raw status", async () => {
    const form = { setError: vi.fn() };
    const error = await failureOf(() => handleNextApiError(() => Promise.reject(refusal())));
    handleFormError(error, form as never);
    expect(toastError).toHaveBeenCalledWith(
      "You don't have permission to do this for this document."
    );
    expect(form.setError).not.toHaveBeenCalled();
  });

  it("puts validation issues on their fields", async () => {
    toastError.mockClear();
    const form = { setError: vi.fn() };
    const invalid = new FetchError("400 Bad Request");
    Object.assign(invalid, {
      statusCode: 400,
      data: { error: "Invalid", details: [{ path: ["target_lng"], message: "Pick a locale" }] },
    });
    const error = await failureOf(() => handleNextApiError(() => Promise.reject(invalid)));
    handleFormError(error, form as never);
    expect(form.setError).toHaveBeenCalledWith("target_lng", { message: "Pick a locale" });
    expect(toastError).not.toHaveBeenCalled();
  });
});

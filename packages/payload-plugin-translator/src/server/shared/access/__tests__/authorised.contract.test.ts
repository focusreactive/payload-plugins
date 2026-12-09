import { describe, it, expectTypeOf } from "vitest";

import type { AuthorisedHandle, AuthorisedWork } from "../authorised.js";
import type { TaskInput } from "../../../modules/task-runner/types.js";

describe("AuthorisedWork", () => {
  it("is not assignable from a task nobody asked about", () => {
    expectTypeOf<TaskInput>().not.toExtend<AuthorisedWork>();
  });

  it("cannot be forged by guessing the brand", () => {
    expectTypeOf<TaskInput & { __brand: "AuthorisedWork" }>().not.toExtend<AuthorisedWork>();
  });

  it("shows a runner the document and the locale pair, and nothing the request asked", () => {
    expectTypeOf<Exclude<keyof AuthorisedWork, symbol>>().toEqualTypeOf<
      "collectionSlug" | "collectionId" | "sourceLng" | "targetLng"
    >();
  });
});

describe("AuthorisedHandle", () => {
  it("is not assignable from a bare string", () => {
    expectTypeOf<string>().not.toExtend<AuthorisedHandle>();
  });

  it("cannot be forged by guessing the brand", () => {
    expectTypeOf<string & { __brand: "AuthorisedHandle" }>().not.toExtend<AuthorisedHandle>();
  });

  it("is not authorised work: a run's name is not the work itself", () => {
    expectTypeOf<AuthorisedHandle>().not.toExtend<AuthorisedWork>();
  });
});

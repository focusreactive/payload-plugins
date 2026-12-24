import { afterAll, beforeAll, expect, it } from "vitest";

import { census } from "../../src";
import { bootFixture, type Booted } from "../support/fixture";

let booted: Booted;

beforeAll(async () => {
  booted = await bootFixture({ afterPolicy: (config) => ({ ...config }) });
});

afterAll(async () => {
  await booted?.cleanup();
});

it("boots from an unchanged shallow copy of the config and still runs the census", async () => {
  expect(census(booted.payload).endpoints.some((endpoint) => endpoint.path === "/notes/echo")).toBe(
    true
  );
  expect((await booted.request("/notes/ping")).status).toBe(200);
});

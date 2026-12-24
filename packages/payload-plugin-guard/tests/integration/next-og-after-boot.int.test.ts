import { REST_GET } from "@payloadcms/next/routes";
import type { Endpoint } from "payload";
import { afterAll, beforeAll, expect, it } from "vitest";

import { census } from "../../src";
import { bootFixture, type Booted } from "../support/fixture";

let booted: Booted;

beforeAll(async () => {
  booted = await bootFixture();
});

afterAll(async () => {
  await booted?.cleanup();
});

it("serves the first API request after the census and treats Next's GET /og as core", async () => {
  const { config } = booted.payload;
  const response = await REST_GET(Promise.resolve(config))(
    new Request("http://localhost/api/access"),
    { params: Promise.resolve({ slug: ["access"] }) }
  );
  expect(response.status).toBe(200);
  const og = census(booted.payload).endpoints.find((endpoint) => endpoint.path === "/og");
  expect(og).toMatchObject({ method: "GET", origin: "core" });
  const late: Endpoint = { method: "get", path: "/late", handler: () => Response.json({}) };
  expect(() => config.endpoints.push(late)).toThrow(/cannot change after the endpoint census/u);
});

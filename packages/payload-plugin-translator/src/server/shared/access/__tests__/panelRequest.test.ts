import { describe, expect, it, vi } from "vitest";
import type { PayloadRequest } from "payload";

import { panelRequest } from "../panelRequest.js";
import { USER, collaboratorsWith, payloadWith } from "./panelDoubles.js";

const LOCALIZATION = {
  defaultLocale: "en",
  fallback: true,
  locales: [{ code: "en" }, { code: "de", fallbackLocale: "en" }],
  localeCodes: ["en", "de"],
};

const requestFor = async (localization: unknown = LOCALIZATION) => {
  const doubles = collaboratorsWith();
  const headers = new Headers({ cookie: "a=b" });
  const req = await panelRequest(
    USER as unknown as NonNullable<PayloadRequest["user"]>,
    { headers, payload: payloadWith(localization) },
    doubles.collaborators
  );
  return { ...doubles, req, headers };
};

describe("the request a gate call gets in the panel", () => {
  it("never passes a locale into createLocalReq, neither as an argument nor on the req", async () => {
    const { built, headers } = await requestFor();

    const options = built[0]?.options ?? {};
    expect(options).not.toHaveProperty("locale");
    expect(options).not.toHaveProperty("fallbackLocale");
    expect(options.req).toEqual({ headers });
    expect(options.user).toBe(USER);
  });

  it("assigns locale and fallbackLocale after construction, as a route without ?locale gets them", async () => {
    const withFallback = await requestFor();
    expect([withFallback.req.locale, withFallback.req.fallbackLocale]).toEqual(["en", "en"]);

    const withoutFallback = await requestFor({ ...LOCALIZATION, fallback: false });
    expect([withoutFallback.req.locale, withoutFallback.req.fallbackLocale]).toEqual([null, false]);

    const noLocalization = await requestFor(false);
    expect([noLocalization.req.locale, noLocalization.req.fallbackLocale]).toEqual([null, null]);
  });

  it("assigns after createLocalReq returned, so its own default cannot win", async () => {
    const order: string[] = [];
    const req = { locale: "en" } as Record<string, unknown>;
    const collaborators = {
      scope: () => new Map(),
      authenticate: vi.fn(),
      buildRequest: vi.fn(async () => {
        order.push("built");
        return req;
      }),
    } as never;
    Object.defineProperty(req, "locale", {
      get: () => "en",
      set: () => {
        order.push("assigned");
      },
      configurable: true,
    });

    await panelRequest(
      USER as never,
      { headers: new Headers(), payload: payloadWith(LOCALIZATION) },
      collaborators
    );

    expect(order[0]).toBe("built");
    expect(order).toContain("assigned");
  });

  it("is local, never the same object twice, and leaves transaction and context to the call", async () => {
    const first = await requestFor();
    const second = await requestFor();

    expect(first.req.payloadAPI).toBe("local");
    expect(first.req.context).toEqual({});
    expect(first.req).not.toBe(second.req);
    expect(first.req.transactionID).toBeUndefined();
  });

  it("hands the panel's own i18n to the request when it has one", async () => {
    const doubles = collaboratorsWith();
    const i18n = { language: "de" } as never;

    await panelRequest(
      USER as never,
      { headers: new Headers(), payload: payloadWith(), i18n },
      doubles.collaborators
    );

    expect(doubles.built[0]?.options.req).toMatchObject({ i18n });
  });
});

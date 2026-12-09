import { beforeEach, describe, expect, it, vi } from "vitest";

import { isSearchRateLimited } from "@/lib/search/searchLimits";

const { requestHeaders } = vi.hoisted(() => ({ requestHeaders: { current: new Headers() } }));

vi.mock("next/headers", () => ({ headers: async () => requestHeaders.current }));

const searchAs = async (headers: Record<string, string>) => {
  requestHeaders.current = new Headers(headers);
  return await isSearchRateLimited();
};

describe("isSearchRateLimited", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2030-01-01T00:00:00Z").getTime() + Math.random() * 1e9);
  });

  it("counts a caller by the address the proxy appended, not by a value the caller put first", async () => {
    let limited = false;
    for (let index = 0; index < 25; index += 1) {
      limited = await searchAs({ "x-forwarded-for": `10.0.0.${index}, 198.51.100.7` });
    }
    expect(limited).toBe(true);
  });

  it("prefers the platform client address header", async () => {
    let limited = false;
    for (let index = 0; index < 25; index += 1) {
      limited = await searchAs({
        "x-forwarded-for": `10.1.0.${index}`,
        "x-vercel-forwarded-for": "198.51.100.8",
      });
    }
    expect(limited).toBe(true);
  });

  it("keeps separate budgets for separate clients", async () => {
    for (let index = 0; index < 25; index += 1)
      await searchAs({ "x-forwarded-for": "198.51.100.9" });
    expect(await searchAs({ "x-forwarded-for": "198.51.100.10" })).toBe(false);
  });
});

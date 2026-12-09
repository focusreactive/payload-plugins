import { describe, expect, it } from "vitest";
import { MAX_IP_LENGTH, MAX_USER_AGENT_LENGTH } from "../../src/constants";
import { clientInfoOf } from "../../src/core/clientInfo";

describe("clientInfoOf", () => {
  it("takes the first x-forwarded-for entry and the user-agent", () => {
    const headers = new Headers({
      "x-forwarded-for": " 203.0.113.7 , 10.0.0.1",
      "x-real-ip": "10.0.0.9",
      "user-agent": "Mozilla/5.0",
    });
    expect(clientInfoOf(headers)).toEqual({ ip: "203.0.113.7", userAgent: "Mozilla/5.0" });
  });

  it("falls back to x-real-ip when x-forwarded-for is missing or empty", () => {
    expect(clientInfoOf(new Headers({ "x-real-ip": "198.51.100.4" })).ip).toBe("198.51.100.4");
    expect(
      clientInfoOf(new Headers({ "x-forwarded-for": " , ", "x-real-ip": "198.51.100.4" })).ip
    ).toBe("198.51.100.4");
  });

  it("is null for what the request does not send, and for a request without headers", () => {
    expect(clientInfoOf(new Headers())).toEqual({ ip: null, userAgent: null });
    expect(clientInfoOf(undefined)).toEqual({ ip: null, userAgent: null });
  });

  it("caps the stored lengths", () => {
    const headers = new Headers({
      "x-forwarded-for": "a".repeat(500),
      "user-agent": "b".repeat(5000),
    });
    const { ip, userAgent } = clientInfoOf(headers);
    expect(ip).toHaveLength(MAX_IP_LENGTH);
    expect(userAgent).toHaveLength(MAX_USER_AGENT_LENGTH);
  });

  it("takes the entry the trusted proxies appended, counted from the right", () => {
    const headers = new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.7, 10.0.0.1" });
    expect(clientInfoOf(headers, { trustedProxies: 1 }).ip).toBe("10.0.0.1");
    expect(clientInfoOf(headers, { trustedProxies: 2 }).ip).toBe("203.0.113.7");
    expect(clientInfoOf(headers, { trustedProxies: 9 }).ip).toBe("6.6.6.6");
  });

  it("ignores a spoofed leading entry when one proxy appends the real address", () => {
    const headers = new Headers({ "x-forwarded-for": "1.2.3.4, 198.51.100.4" });
    expect(clientInfoOf(headers, { trustedProxies: 1 }).ip).toBe("198.51.100.4");
  });

  it("reads the configured header instead of x-forwarded-for", () => {
    const headers = new Headers({
      "x-forwarded-for": "1.2.3.4",
      "cf-connecting-ip": "198.51.100.4",
    });
    expect(clientInfoOf(headers, { header: "cf-connecting-ip" }).ip).toBe("198.51.100.4");
    expect(
      clientInfoOf(new Headers({ "x-forwarded-for": "1.2.3.4" }), { header: "cf-connecting-ip" }).ip
    ).toBeNull();
  });
});

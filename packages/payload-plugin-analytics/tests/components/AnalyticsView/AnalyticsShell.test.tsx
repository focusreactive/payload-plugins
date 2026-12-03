import { render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AnalyticsShell } from "../../../src/components/AnalyticsView/AnalyticsShell";
import { setPluginConfig, setResolvedLayout } from "../../../src/config";
import { resolveLayout } from "../../../src/services/layout/resolveLayout";
import type { AnalyticsOptions } from "../../../src/types/config";

const url = vi.hoisted(() => ({ search: "" }));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(url.search),
  usePathname: () => "/admin/analytics",
}));

vi.mock("next/dynamic", () => ({
  default: () => () => null,
}));

const baseConfig = {
  ga4: {
    propertyId: "1",
    measurementId: "G-X",
    serviceAccount: { clientEmail: "x", privateKey: "x" },
  },
} as AnalyticsOptions;
const { resolved, registry } = resolveLayout(baseConfig);

beforeAll(() => {
  setPluginConfig(baseConfig);
  setResolvedLayout(resolved, registry);
});

beforeEach(() => {
  url.search = "";
  // Stub fetch so the wrappers' queries don't blow up jsdom.
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(Response.json({}, { headers: { "Content-Type": "application/json" } }))
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AnalyticsShell", () => {
  it("renders page title, FilterBar, RefreshButton, and the Overview tab by default", () => {
    render(<AnalyticsShell title="Analytics" layout={resolved} clientRegistry={{}} />);
    expect(screen.getByRole("heading", { name: /Analytics/iu })).toBeInTheDocument();
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Overview");
    expect(screen.getByRole("button", { name: /Refresh/iu })).toBeInTheDocument();
  });

  it.each([
    ["sessions", "Sessions"],
    ["ab", "A/B"],
  ])("opens Overview when ?tab=%s names a tab the user is not offered", (tab, label) => {
    url.search = `tab=${tab}`;
    render(<AnalyticsShell title="Analytics" layout={resolved} clientRegistry={{}} />);
    expect(screen.getByRole("tab", { selected: true })).toHaveTextContent("Overview");
    expect(screen.queryByRole("tab", { name: label })).not.toBeInTheDocument();
  });
});

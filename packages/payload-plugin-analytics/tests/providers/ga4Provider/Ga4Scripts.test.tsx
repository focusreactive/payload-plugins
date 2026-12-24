import { render } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { Ga4Scripts } from "../../../src/providers/ga4Provider/Ga4Scripts";

vi.mock("next/script", () => ({
  default: ({ id, src, children }: { id: string; src?: string; children?: ReactNode }) => (
    <div data-testid={id} data-src={src}>
      {children}
    </div>
  ),
}));

describe("Ga4Scripts", () => {
  it("loads gtag for a GA4 measurement id", () => {
    const { getByTestId } = render(<Ga4Scripts measurementId="G-ABC123" />);
    expect(getByTestId("ga4-script").getAttribute("data-src")).toBe(
      "https://www.googletagmanager.com/gtag/js?id=G-ABC123"
    );
    expect(getByTestId("ga4-init").textContent).toContain(`gtag('config', "G-ABC123"`);
  });

  it("renders nothing for a value that is not a measurement id", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const { container } = render(<Ga4Scripts measurementId={"G-1', {}); alert(1); //"} />);
    expect(container.innerHTML).toBe("");
    expect(error).toHaveBeenCalled();
  });
});

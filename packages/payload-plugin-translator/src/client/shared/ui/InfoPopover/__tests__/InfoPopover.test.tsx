// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { InfoCircleIcon } from "../../../lib/assets/icons/InfoCircleIcon";
import InfoPopover from "../InfoPopover";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

afterEach(cleanup);

describe("InfoPopover", () => {
  it("names its trigger and shows the content when it is activated", async () => {
    render(<InfoPopover label="About blocks added whole" content="Copied as one piece." />);
    const trigger = screen.getByRole("button", { name: "About blocks added whole" });

    expect(trigger.innerHTML).toBe(render(<InfoCircleIcon />).container.innerHTML);
    expect(screen.queryByText("Copied as one piece.")).toBeNull();

    fireEvent.click(trigger);

    expect(await screen.findByText("Copied as one piece.")).toBeTruthy();
  });

  it("does not open on hover alone", () => {
    vi.useFakeTimers();
    try {
      render(<InfoPopover label="About blocks added whole" content="Copied as one piece." />);
      const trigger = screen.getByRole("button", { name: "About blocks added whole" });

      fireEvent.pointerMove(trigger, { pointerType: "mouse" });
      act(() => {
        vi.advanceTimersByTime(1000);
      });

      expect(screen.queryByText("Copied as one piece.")).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});

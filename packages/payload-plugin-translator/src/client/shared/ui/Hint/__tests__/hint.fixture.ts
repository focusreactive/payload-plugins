import { fireEvent, screen, waitFor } from "@testing-library/react";
import { vi } from "vitest";

vi.stubGlobal(
  "ResizeObserver",
  class {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
);

export async function hintOf(target: HTMLElement): Promise<string | null> {
  fireEvent.pointerMove(target, { pointerType: "mouse" });
  const text = (await screen.findByRole("tooltip")).textContent;
  fireEvent.pointerLeave(target, { pointerType: "mouse" });
  await waitFor(() => expect(screen.queryByRole("tooltip")).toBeNull());
  return text;
}

export async function expectNoHint(target: HTMLElement): Promise<void> {
  fireEvent.pointerMove(target, { pointerType: "mouse" });
  await new Promise((resolve) => setTimeout(resolve, 450));
  expect(screen.queryByRole("tooltip")).toBeNull();
  fireEvent.pointerLeave(target, { pointerType: "mouse" });
}

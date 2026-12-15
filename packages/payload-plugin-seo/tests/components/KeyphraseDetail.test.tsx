// @vitest-environment jsdom
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { KeyphraseDetail } from "../../src/components/SeoDrawer/tabs/keyphrase/KeyphraseDetail";

afterEach(() => {
  cleanup();
});

const base = {
  entry: { id: "a", text: "payload cms", synonyms: [] },
  duplicate: false,
  analysis: { kind: "hint" as const, message: "keyphrase.hintEmpty" as const },
  onTextChange: vi.fn(),
  onAddSynonym: vi.fn(),
  onRemoveSynonym: vi.fn(),
  onSetFocus: vi.fn(),
  onRemove: vi.fn(),
};

describe("KeyphraseDetail", () => {
  it("focus keyphrase shows neither Set as focus nor Remove", () => {
    render(<KeyphraseDetail {...base} isFocus />);
    expect(screen.queryByRole("button", { name: /set as focus/iu })).toBeNull();
    expect(screen.queryByRole("button", { name: /remove/iu })).toBeNull();
    expect(screen.getByLabelText(/focus keyphrase/iu)).toBeTruthy();
  });

  it("related keyphrase shows both Set as focus and Remove", () => {
    render(<KeyphraseDetail {...base} isFocus={false} />);
    expect(screen.getByRole("button", { name: /set as focus/iu })).toBeTruthy();
    expect(screen.getByRole("button", { name: /remove/iu })).toBeTruthy();
    expect(screen.getByLabelText(/related keyphrase/iu)).toBeTruthy();
  });

  it("shows a duplicate warning and typing calls onTextChange", () => {
    render(<KeyphraseDetail {...base} isFocus duplicate />);
    expect(screen.getByText(/already in your keyphrase list/iu)).toBeTruthy();
    fireEvent.change(screen.getByLabelText(/focus keyphrase/iu), { target: { value: "x" } });
    expect(base.onTextChange).toHaveBeenCalledWith("x");
  });

  it("shows the usage notice slot unless the keyphrase is a duplicate", () => {
    const notice = <div data-testid="usage" />;
    const { rerender } = render(<KeyphraseDetail {...base} isFocus usageNotice={notice} />);
    expect(screen.getByTestId("usage")).toBeTruthy();
    rerender(<KeyphraseDetail {...base} isFocus duplicate usageNotice={notice} />);
    expect(screen.queryByTestId("usage")).toBeNull();
  });

  it("renders the analyzing loader", () => {
    render(<KeyphraseDetail {...base} isFocus analysis={{ kind: "analyzing" }} />);
    expect(screen.getByText(/analyzing keyphrase/iu)).toBeTruthy();
  });
});

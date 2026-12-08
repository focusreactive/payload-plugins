// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PanelActions } from "../PanelActions.js";

afterEach(cleanup);

const WARNING = "Blocks that exist only in a target locale are removed.";

const showActions = (warning: string | null) => {
  const onTranslate = vi.fn();
  render(
    <PanelActions warning={warning} disabled={false} onTranslate={onTranslate} onClose={vi.fn()} />
  );
  return onTranslate;
};

const pressTranslate = () => {
  const translate = screen.getByRole("button", { name: "Translate" });
  translate.focus();
  fireEvent.click(translate);
};

describe("the bulk panel's confirmation and focus", () => {
  it("moves focus to Keep when Translate asks its question", () => {
    showActions(WARNING);

    pressTranslate();

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Keep" }));
  });

  it("puts focus back on Translate when Keep closes the question", () => {
    const onTranslate = showActions(WARNING);
    pressTranslate();

    fireEvent.click(screen.getByRole("button", { name: "Keep" }));

    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Translate" }));
    expect(onTranslate).not.toHaveBeenCalled();
  });

  it("puts focus back on Translate when Rebuild confirms", () => {
    const onTranslate = showActions(WARNING);
    pressTranslate();

    fireEvent.click(screen.getByRole("button", { name: "Confirm: rebuild" }));

    expect(onTranslate).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Translate" }));
  });

  it("translates at once, focus staying on Translate, when there is nothing to warn about", () => {
    const onTranslate = showActions(null);

    pressTranslate();

    expect(onTranslate).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Translate" }));
  });
});

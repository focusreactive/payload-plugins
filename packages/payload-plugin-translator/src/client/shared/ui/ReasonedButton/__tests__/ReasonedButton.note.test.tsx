// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { ReasonedButton } from "../ReasonedButton.js";

const NOTE = "Starting a new run replaces the failed one — Français stays untranslated.";

afterEach(cleanup);

describe("a note on a reasoned button", () => {
  it("describes the button while it can act", () => {
    render(
      <ReasonedButton reason={null} note={NOTE}>
        Translate
      </ReasonedButton>
    );

    const button = screen.getByRole("button", { name: "Translate", description: NOTE });
    expect(button.getAttribute("aria-disabled")).toBe("false");
    expect(screen.queryByText(NOTE)?.closest("[hidden]")).not.toBeNull();
  });

  it("gives way to the reason while the button cannot act", () => {
    render(
      <ReasonedButton reason="Tick a locale to translate" note={NOTE}>
        Translate
      </ReasonedButton>
    );

    expect(
      screen.getByRole("button", { name: "Translate", description: "Tick a locale to translate" })
    ).toBeTruthy();
  });
});

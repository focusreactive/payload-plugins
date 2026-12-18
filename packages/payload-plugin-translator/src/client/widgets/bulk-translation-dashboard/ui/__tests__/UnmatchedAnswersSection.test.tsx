// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { UnmatchedAnswersSection } from "../UnmatchedAnswersSection";

const renderSection = (mostInOneDocument: number) =>
  render(
    <UnmatchedAnswersSection
      name="unmatched"
      unmatched={{
        state: "read",
        summary: {
          documentsWithUnmatched: 1,
          documentsRead: 1,
          mostInOneDocument,
          unchecked: false,
          asks: true,
        },
      }}
      checking={false}
      answer="skip"
      original="English"
      counted={(count) => `${count}`}
      onAnswer={() => {}}
    />
  );

afterEach(cleanup);

describe("the heading of blocks that don't match", () => {
  it("keeps the heading text and the tag in separate elements", () => {
    renderSection(1);

    const heading = screen.getByRole("heading", { level: 3 });
    const tag = screen.getByRole("img", { name: /Doesn't match/u });
    expect(heading.contains(tag)).toBe(true);
    expect(tag.textContent).toContain("Doesn't match");
    expect(tag.parentElement?.parentElement).toBe(heading);
    expect(heading.firstElementChild?.textContent).toBe("Blocks that don't match the original");
    expect(heading.firstElementChild).not.toBe(tag);
  });

  it("says Don't match with the count for several blocks", () => {
    renderSection(3);

    expect(screen.getByRole("img", { name: /Don't match/u }).textContent).toContain(
      "3 Don't match"
    );
  });
});

import { describe, expect, it } from "vitest";

import IconButton from "../../IconButton/IconButton.js";
import { ReasonedButton } from "../ReasonedButton.js";

export const typeChecks = [
  // @ts-expect-error a reasoned button is never natively disabled
  <ReasonedButton key="disabled" reason={null} disabled />,
  // @ts-expect-error only the reason describes a reasoned button
  <ReasonedButton key="described" reason={null} aria-describedby="other" />,
  // @ts-expect-error only busy marks a reasoned button busy
  <ReasonedButton key="busy" reason={null} aria-busy />,
  // @ts-expect-error an icon button is never natively disabled
  <IconButton key="icon" icon="close" aria-label="Close panel" disabled />,
];

describe("the props that make a button not operable", () => {
  it("are checked by the type checker", () => {
    expect(typeChecks).toHaveLength(4);
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { expectNoHint, hintOf } from "../../../../shared/ui/Hint/__tests__/hint.fixture";
import { SCENARIOS } from "../../../../entities/translation/__tests__/stub-world/scenarios/index";
import { CONTENTS, openPanel, rowOf, seeded, show, tracked } from "./panel.fixture";

vi.mock("@payloadcms/ui", () => ({ useDocumentInfo: () => ({ lastUpdateTime: 0 }) }));

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const LONG_LABELS = [
  { code: "en", label: "English" },
  { code: "de", label: "Português (Brasil)" },
  { code: "fr", label: "中文（台灣，繁體）" },
  { code: "es", label: "Español" },
  { code: "nl", label: "Nederlands" },
];

const sharedParentOf = (first: Element, second: Element): Element | null => {
  let parent = first.parentElement;
  while (parent && !parent.contains(second)) parent = parent.parentElement;
  return parent;
};

describe("the document panel — a long locale label", () => {
  it("keeps the full label on the name, the include checkbox and the expand button", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(900);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    show({ choices: LONG_LABELS });
    const dialog = await openPanel();
    await within(dialog).findByText("Português (Brasil)", { selector: "span" });

    for (const label of ["Português (Brasil)", "中文（台灣，繁體）"]) {
      const row = rowOf(dialog, label);
      expect(await hintOf(row.getByText(label, { selector: "span" }))).toBe(label);
      expect(row.getByRole("checkbox", { name: `Include ${label} in the run` })).toBeTruthy();
      expect(row.getByRole("button", { name: `Show ${label} fields` })).toBeTruthy();
    }
  });
});

describe("the document panel — a short locale label", () => {
  it("shows no hint on a name that fits", async () => {
    vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(100);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(300);
    show({ choices: LONG_LABELS });
    const dialog = await openPanel();
    const name = await within(dialog).findByText("Português (Brasil)", { selector: "span" });

    await expectNoHint(name);
  });
});

describe("the document panel — notes beside a locale's status", () => {
  it("keeps the former-original note and the Doesn't match tag in the status column", async () => {
    show({
      rules: {
        ...SCENARIOS.empty,
        seed: () => ({
          contents: { ...CONTENTS, de: { ...tracked({}), sourceLocale: "fr" } },
          run: null,
          rows: {
            fr: {
              unlinkedLists: [{ address: "sidebar", sourceRows: 2, targetRows: 3 }],
              missingRows: [],
            },
          },
        }),
      },
    });
    const dialog = await openPanel();
    await within(dialog).findByText("Deutsch", { selector: "span" });

    const german = rowOf(dialog, "Deutsch");
    const noteColumn = sharedParentOf(
      german.getByText("Up to date"),
      german.getByText("from Français — former original")
    );
    expect(noteColumn?.contains(german.getByText("Deutsch", { selector: "span" }))).toBe(false);

    const french = rowOf(dialog, "Français");
    const tagColumn = sharedParentOf(
      french.getByText("1 Changed"),
      french.getByRole("img", { name: /Don.t match/u })
    );
    expect(tagColumn?.contains(french.getByText("Français", { selector: "span" }))).toBe(false);
  });
});

describe("the document panel — a field's name", () => {
  it("is the label of its checkbox, and toggles it unless the field is locked", async () => {
    show({
      rules: {
        ...SCENARIOS.empty,
        seed: () => ({
          contents: CONTENTS,
          run: null,
          rows: { fr: { unlinkedLists: [], missingRows: ["sections.b1"] } },
        }),
      },
    });
    const dialog = await openPanel();
    fireEvent.click(await within(dialog).findByRole("button", { name: "Show Français fields" }));

    const summary = within(dialog).getByLabelText("Summary") as HTMLInputElement;
    expect(summary.getAttribute("aria-label")).toBeNull();
    const before = summary.checked;
    fireEvent.click(within(dialog).getByText("Summary"));
    expect(summary.checked).toBe(!before);

    fireEvent.click(within(dialog).getByText("Heading"));
    const lead = within(dialog).getByLabelText("Lead") as HTMLInputElement;
    expect(lead.disabled).toBe(true);
    fireEvent.click(within(dialog).getByText("Lead"));
    expect(lead.checked).toBe(true);
  });
});

describe("the document panel — rows line up", () => {
  const beforeName = (dialog: HTMLElement, label: string) => {
    return rowOf(dialog, label).getByText(label, { selector: "span" }).parentElement?.parentElement
      ?.previousElementSibling;
  };

  it("keeps the checkbox's slot, empty and hidden, in a row that offers no checkbox", async () => {
    show({ rules: seeded({ status: "failed", locales: ["fr", "es"] }) });
    const dialog = await openPanel();
    await within(dialog).findByRole("alert");

    for (const label of ["Français", "Español"]) {
      const slot = beforeName(dialog, label);
      expect(slot).toBeTruthy();
      expect(slot?.childNodes).toHaveLength(0);
      expect(slot?.getAttribute("aria-hidden")).toBe("true");
    }
    expect(
      within(beforeName(dialog, "Nederlands") as HTMLElement).getByRole("checkbox", {
        name: "Include Nederlands in the run",
      })
    ).toBeTruthy();
  });
});

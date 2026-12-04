import type { LeafVerdict } from "../../../../../../types/wire/DocumentTranslationState.js";
import type { LeafAddress } from "../../../../../../types/wire/primitives.js";
import { leavesOf, type StubFixture } from "../model/index.js";

export const FIXTURE_DOCUMENT: StubFixture = {
  tree: [
    { kind: "leaf", label: "Title", address: "title", required: true },
    { kind: "leaf", label: "Summary", address: "summary", required: false },
    {
      kind: "group",
      label: "Sections",
      address: "sections",
      children: [
        {
          kind: "group",
          label: "Hero",
          address: "sections.b1",
          children: [
            { kind: "leaf", label: "Heading", address: "sections.b1.heading", required: false },
            { kind: "leaf", label: "Lead", address: "sections.b1.lead", required: false },
          ],
        },
        {
          kind: "group",
          label: "Text",
          address: "sections.b2",
          children: [{ kind: "leaf", label: "Body", address: "sections.b2.body", required: false }],
        },
      ],
    },
    {
      kind: "own-rows",
      label: "Sidebar",
      address: "sidebar",
      children: [
        {
          kind: "group",
          label: "Note 1",
          address: "sidebar.s1",
          children: [{ kind: "leaf", label: "Line", address: "sidebar.s1.text", required: false }],
        },
        {
          kind: "group",
          label: "Note 2",
          address: "sidebar.s2",
          children: [{ kind: "leaf", label: "Line", address: "sidebar.s2.text", required: false }],
        },
      ],
    },
    { kind: "leaf", label: "Meta description", address: "meta.description", required: false },
  ],
  excluded: ["Slug"],
};

const DRIFT: Readonly<Record<LeafAddress, LeafVerdict>> = {
  summary: "drifted",
  "sections.b2.body": "unanswered",
  "meta.description": "unanswered",
};

export function currentVerdicts(): Record<LeafAddress, LeafVerdict> {
  return Object.fromEntries(
    leavesOf(FIXTURE_DOCUMENT.tree).map((address): [LeafAddress, LeafVerdict] => [
      address,
      "current",
    ])
  );
}

export function driftedVerdicts(): Record<LeafAddress, LeafVerdict> {
  return { ...currentVerdicts(), ...DRIFT };
}

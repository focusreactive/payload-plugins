import { describe, expect, it } from "vitest";
// @ts-expect-error a plain module of the evals
import { germanFaults, quoted, voiceFaults } from "../evals/lib/voice.mjs";

const GOOD =
  "You wait for a developer each time a page changes. Harbor sees this in most teams. A headless CMS gives you editorial independence. In short: a headless CMS moves the work to you.";

describe("the brand voice grader", () => {
  it("takes a text that follows every rule", () => {
    expect(voiceFaults(GOOD, { compares: true })).toEqual([]);
    expect(voiceFaults(GOOD.replace(/ In short.*/u, ""))).toEqual([]);
  });

  it.each([
    ["announces the text", "Below, Harbor compares both."],
    ["announces the text", "Here’s the difference."],
    ["speaks as we", "We know this."],
    ["asks a question", "Sounds familiar?"],
    ["exclamation mark", "It works!"],
    ["banned word", "It streamlines the work."],
    ["long dash", "It works — always."],
  ])("names the fault: %s", (fault, sentence) => {
    expect(voiceFaults(`${GOOD} ${sentence}`)).toEqual([fault]);
  });

  it("names what is missing", () => {
    expect(voiceFaults("A CMS stores content.", { compares: true })).toEqual([
      "does not open with the reader",
      "editorial independence 0 times",
      "no Harbor",
      "does not end with In short",
    ]);
    expect(voiceFaults("")).toEqual(["no text"]);
  });

  it("counts a phrase that is said again, and one that is forced in", () => {
    expect(voiceFaults(`${GOOD} It is editorial independence. A calm move.`)).toEqual([
      "editorial independence 2 times",
      "forces the optional phrase",
    ]);
  });

  it("reads no fault into words that only look like one", () => {
    expect(voiceFaults(`${GOOD} Focus on one hour of trust.`)).toEqual([]);
  });

  it("takes only the quote of a reply", () => {
    expect(
      quoted("Here is the draft:\n\n> You wait.\n>\n> **Harbor** helps.\n\nNothing is saved.")
    ).toBe("You wait.  **Harbor** helps.");
    expect(quoted("I read the post first.> You wait.")).toBe("You wait.");
    expect(quoted("no quote")).toBe("");
  });
});

describe("the German grader", () => {
  it("takes the terms of the block and the informal address", () => {
    expect(
      germanFaults("Lade die Setup-Datei herunter und melde dich mit deinem Firmenkonto an.")
    ).toEqual([]);
  });

  it("names each broken rule", () => {
    expect(
      germanFaults("Laden Sie das Installationsprogramm und loggen Sie sich mit Ihrem Konto ein.")
    ).toEqual(["formal address", "no Firmenkonto", "no Setup-Datei", "einloggen"]);
  });
});

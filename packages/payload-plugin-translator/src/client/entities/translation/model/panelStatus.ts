/** The single aggregate signal shown on the document's translate trigger; detail lives in the panel. */
export type PanelStatus =
  | { kind: "failed" }
  | { kind: "running" }
  | { kind: "stale"; staleLocales: string[] }
  | { kind: "fresh" }
  | { kind: "none" };

export type MarkerTone = Exclude<PanelStatus["kind"], "fresh" | "none">;

type DotColor = "red" | "blue" | "amber";

export const MARKER_DOT: Record<MarkerTone, { color: DotColor; animated?: boolean }> = {
  failed: { color: "red" },
  running: { color: "blue", animated: true },
  stale: { color: "amber" },
};

export function describePanelStatus(
  status: PanelStatus | undefined,
  noStatusTitle: string
): { tone?: MarkerTone; title: string } {
  switch (status?.kind) {
    case "failed":
      return { tone: "failed", title: "Last translation failed" };
    case "running":
      return { tone: "running", title: "Translation in progress…" };
    case "stale":
      return {
        tone: "stale",
        title: `Out of date: ${status.staleLocales.map((l) => l.toLowerCase()).join(", ")}`,
      };
    case "fresh":
      return { title: "Translations up to date" };
    default:
      return { title: noStatusTitle };
  }
}

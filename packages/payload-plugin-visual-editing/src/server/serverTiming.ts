export const SERVER_TIMING_HEADER = "Server-Timing";

export type Timings = {
  measure<Result>(phase: string, run: () => Promise<Result> | Result): Promise<Result>;
  header(): string;
};

// Only phase names and durations: the header is read from the Network tab to tell what a slow answer is made of.
export const timingsOf = (): Timings => {
  const startedAt = performance.now();
  const phases: [string, number][] = [];
  return {
    header: () =>
      [...phases, ["total", performance.now() - startedAt] as const]
        .map(([phase, ms]) => `${phase};dur=${ms.toFixed(1)}`)
        .join(", "),
    async measure(phase, run) {
      const phaseStartedAt = performance.now();
      try {
        return await run();
      } finally {
        phases.push([phase, performance.now() - phaseStartedAt]);
      }
    },
  };
};

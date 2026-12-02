import { vi } from "vitest";

type Report = { rows?: Array<Record<string, unknown>> };
type Request = Record<string, unknown>;

const noRows = (): Report => ({ rows: [] });

/** Stands in for the GA4 Data API client: records every request, answers from `respond`. */
export function fakeGa4() {
  const requests: Request[] = [];
  let respond: (request: Request) => Report = noRows;
  let failure: string | undefined;

  const answer = (request: Request) => {
    requests.push(request);
    if (failure !== undefined) throw new Error(failure);
    return respond(request);
  };

  return {
    requests,
    client: {
      runReport: vi.fn(async (request: Request) => [answer(request)]),
      batchRunReports: vi.fn(async ({ requests: list }: { requests: Request[] }) => [
        { reports: list.map(answer) },
      ]),
    },
    respondWith: (fn: (request: Request) => Report) => {
      respond = fn;
    },
    failWith: (message: string) => {
      failure = message;
    },
    reset: () => {
      requests.length = 0;
      respond = noRows;
      failure = undefined;
    },
  };
}

export const row = (dimensions: string[], metrics: string[]) => ({
  dimensionValues: dimensions.map((value) => ({ value })),
  metricValues: metrics.map((value) => ({ value })),
});

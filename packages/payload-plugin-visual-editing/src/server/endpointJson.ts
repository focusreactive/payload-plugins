import type { Timings } from "./serverTiming.js";

import { SERVER_TIMING_HEADER } from "./serverTiming.js";

export const json = (body: unknown, status: number, timings?: Timings): Response =>
  Response.json(body, {
    headers: {
      "Cache-Control": "no-store",
      ...(timings && { [SERVER_TIMING_HEADER]: timings.header() }),
    },
    status,
  });

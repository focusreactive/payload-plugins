"use client";

export class AnalyticsHttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
    this.name = "AnalyticsHttpError";
  }
}

export interface AnalyticsFetchOptions {
  signal?: AbortSignal;
}

const API_BASE = "/api";

export async function analyticsFetch<TBody, TRes>(
  path: string,
  body: TBody,
  opts: AnalyticsFetchOptions = {}
): Promise<TRes> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    credentials: "include",
    signal: opts.signal,
  });

  if (!res.ok) {
    let message = res.statusText;

    try {
      const raw = (await res.json()) as { error?: unknown };

      if (typeof raw?.error === "string") message = raw.error;
    } catch {
      message = res.statusText;
    }

    throw new AnalyticsHttpError(res.status, message);
  }

  return (await res.json()) as TRes;
}

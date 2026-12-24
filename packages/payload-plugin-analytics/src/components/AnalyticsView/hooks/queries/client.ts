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

async function errorMessageOf(res: Response): Promise<string> {
  try {
    const raw = (await res.json()) as { error?: unknown };

    return typeof raw?.error === "string" ? raw.error : res.statusText;
  } catch {
    return res.statusText;
  }
}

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
    throw new AnalyticsHttpError(res.status, await errorMessageOf(res));
  }

  return (await res.json()) as TRes;
}

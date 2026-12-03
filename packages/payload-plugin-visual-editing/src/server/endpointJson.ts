export const json = (body: unknown, status: number): Response =>
  Response.json(body, { headers: { "Cache-Control": "no-store" }, status });

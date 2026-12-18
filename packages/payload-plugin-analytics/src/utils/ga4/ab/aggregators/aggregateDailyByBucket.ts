import { dim, type Ga4Row } from "../../rows";

export function aggregateDailyByBucket(rows: Ga4Row[]): Record<string, Record<string, number>> {
  const map = new Map<string, Map<string, Set<string>>>();

  for (const r of rows) {
    const date = dim(r, 0);
    const bucket = dim(r, 1);
    const sid = dim(r, 2);

    if (!bucket || !date || !sid) continue;

    let perBucket = map.get(bucket);
    if (!perBucket) {
      perBucket = new Map();
      map.set(bucket, perBucket);
    }
    let sessions = perBucket.get(date);
    if (!sessions) {
      sessions = new Set();
      perBucket.set(date, sessions);
    }
    sessions.add(sid);
  }

  const out: Record<string, Record<string, number>> = {};
  for (const [b, perDate] of map) {
    const counts: Record<string, number> = {};
    for (const [d, set] of perDate) counts[d] = set.size;
    out[b] = counts;
  }

  return out;
}

import { dim, metricInt, type Ga4Row } from "../../rows";

export function aggregateBucketConversions(rows: Ga4Row[]): {
  byBucket: Record<string, { convertingSessions: number; rawConversions: number }>;
  byBucketLead: Record<string, Record<string, number>>;
} {
  const convSessions = new Map<string, Set<string>>();
  const rawByBucket = new Map<string, number>();
  const leadSessions = new Map<string, Map<string, Set<string>>>();

  for (const r of rows) {
    const bucket = dim(r, 0);
    if (!bucket) continue;

    const sid = dim(r, 1);
    const leadType = dim(r, 2);
    const count = metricInt(r, 0);

    rawByBucket.set(bucket, (rawByBucket.get(bucket) ?? 0) + count);

    if (sid) {
      let sessions = convSessions.get(bucket);
      if (!sessions) {
        sessions = new Set();
        convSessions.set(bucket, sessions);
      }
      sessions.add(sid);

      if (leadType) {
        let perLead = leadSessions.get(bucket);
        if (!perLead) {
          perLead = new Map();
          leadSessions.set(bucket, perLead);
        }
        let perLeadSessions = perLead.get(leadType);
        if (!perLeadSessions) {
          perLeadSessions = new Set();
          perLead.set(leadType, perLeadSessions);
        }
        perLeadSessions.add(sid);
      }
    }
  }
  const byBucket: Record<string, { convertingSessions: number; rawConversions: number }> = {};
  for (const b of new Set([...convSessions.keys(), ...rawByBucket.keys()])) {
    byBucket[b] = {
      convertingSessions: convSessions.get(b)?.size ?? 0,
      rawConversions: rawByBucket.get(b) ?? 0,
    };
  }

  const byBucketLead: Record<string, Record<string, number>> = {};
  for (const [b, perLead] of leadSessions) {
    const counts: Record<string, number> = {};
    for (const [lt, set] of perLead) counts[lt] = set.size;
    byBucketLead[b] = counts;
  }
  return { byBucket, byBucketLead };
}

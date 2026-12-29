// The seeded documents are kept in the database of the host, so they go away together with it.
// The schema is their own: Payload compares the tables of its schema with the config and drops others.
export async function readSnapshots(db) {
  await db.query("CREATE SCHEMA IF NOT EXISTS content_agent_evals");
  await db.query(
    "CREATE TABLE IF NOT EXISTS content_agent_evals.snapshots (name text PRIMARY KEY, document json NOT NULL)"
  );
  const { rows } = await db.query("SELECT name, document FROM content_agent_evals.snapshots");

  return Object.fromEntries(rows.map((row) => [row.name, row.document]));
}

/** A stored snapshot never changes: a later run can find a document that an earlier run edited. */
export async function saveSnapshots(db, snapshots) {
  for (const [name, document] of Object.entries(snapshots))
    await db.query(
      "INSERT INTO content_agent_evals.snapshots (name, document) VALUES ($1, $2) ON CONFLICT (name) DO NOTHING",
      [name, JSON.stringify(document)]
    );
}

const { BASE, KIT, STAND, env, requireStand } = await import(`${process.env.VIDEO_KIT}/profiles/payload-plugin/stand.mjs`);
const { Client } = requireStand("pg");

const tokenOf = async (request, base) => {
  const response = await request.post(`${base}/api/users/login`, {
    data: { email: env.VIDEO_ADMIN_EMAIL, password: env.VIDEO_ADMIN_PASSWORD },
  });
  if (!response.ok()) throw new Error("login failed " + response.status());
  return (await response.json()).token;
};

export default {
  repoRoot: STAND,
  base: BASE,
  viewport: { width: 1440, height: 810 },
  clean: true,
  login: tokenOf,
  async prepare(request, base) {
    const headers = { Authorization: `JWT ${await tokenOf(request, base)}` };
    const page = await (await request.get(`${base}/api/page/59?draft=true&depth=0`, { headers })).json();
    if (page.title !== "Pricing" || page._status !== "published") {
      const response = await request.patch(`${base}/api/page/59?depth=0`, {
        data: { title: "Pricing", _status: "published" },
        headers,
      });
      if (!response.ok()) throw new Error("restore failed " + response.status());
    }
    const db = new Client({ connectionString: env.DATABASE_URL });
    await db.connect();
    await db.query("delete from audit_events where id > 393");
    await db.query("delete from audit_events where ip = '203.0.113.66' and user_agent like 'python-requests%'");
    await db.query(`
      insert into audit_events (occurred_at, action, status, actor_type, actor_source, via, target_kind, target_slug, request_id, ip, user_agent, metadata)
      select date_trunc('day', now() - interval '1 day') + interval '2 hours 14 minutes' + (n * interval '14 seconds'),
        'auth.login_failed', 'failure', 'anonymous', 'inferred', 'rest', 'auth', 'users', gen_random_uuid()::text,
        '203.0.113.66', 'python-requests/2.32.3',
        '{"reason":"invalid_credentials","identifierHash":"e1afe4dc632173fc388a8c35eb45d977"}'::jsonb
      from generate_series(0, 7) n`);
    await db.end();
  },
  inject: [`${KIT}/profiles/payload-plugin/payload.js`],
  stepsFile: "./steps.js",
  warm: [
    "/admin/collections/audit-events?limit=10&sort=-occurredAt&columns=%5B%22occurredAt%22%2C%22action%22%2C%22actor.type%22%2C%22actor.label%22%2C%22target.slug%22%2C%22target.label%22%2C%22via%22%5D",
    "/admin/collections/audit-events/221",
    "/admin/collections/audit-events/383",
    "/admin/collections/page/59",
  ],
  start: "/admin/collections/audit-events?limit=10&sort=-occurredAt&columns=%5B%22occurredAt%22%2C%22action%22%2C%22actor.type%22%2C%22actor.label%22%2C%22target.slug%22%2C%22target.label%22%2C%22via%22%5D",
  intro: { h: "Audit log<br>for Payload CMS", p: "Every sign-in, every change, every actor" },
  steps: ["intro", "overview", "signIn", "failed", "failedDetail", "docHistory", "eventDetail", "agents", "live", "exportCsv", "outro"],
  output: "take.mp4",
};

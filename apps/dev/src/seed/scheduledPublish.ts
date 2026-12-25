import type { DataFromCollectionSlug, Payload, TypedUser } from "payload";

const DAY = 24 * 60 * 60 * 1000;
const SEEDED_JOB = "seed-admin-kit:scheduled-publish";

type SeededJob = { id: string | number; waitUntil: string };

export const schedulePublish = async (
  payload: Payload,
  page: Pick<DataFromCollectionSlug<"pages">, "id">,
  admin: Pick<TypedUser, "id">
) => {
  const earlier = await payload.kv.get<SeededJob>(SEEDED_JOB);
  if (earlier) {
    // SQLite can give a finished job's id to a new one, so the time has to match too.
    // security-allow local-api: clears the one publish job an earlier run of the sandbox seed queued, whose page is gone
    await payload.delete({
      collection: "payload-jobs",
      where: {
        and: [{ id: { equals: earlier.id } }, { waitUntil: { equals: earlier.waitUntil } }],
      },
    });
  }

  const waitUntil = new Date(Date.now() + DAY);
  // security-allow local-api: queues Payload's own publish task for a page the sandbox seed created, as its admin user
  const { id } = await payload.jobs.queue({
    task: "schedulePublish",
    waitUntil,
    input: {
      type: "publish",
      doc: { relationTo: "pages", value: page.id },
      user: { relationTo: "users", value: admin.id },
    },
  });
  await payload.kv.set(SEEDED_JOB, { id, waitUntil: waitUntil.toISOString() });
};

import config from "@payload-config";
import {
  runScheduledPublish,
  scheduledPublishRoute,
} from "@focus-reactive/payload-plugin-scheduling/next";

const runWithSecret = scheduledPublishRoute({ config });

const runInPrivateFunction = async () => {
  await runScheduledPublish({ config });
  return Response.json({ ok: true });
};

export const GET = runWithSecret;
export const POST = process.env.VERCEL_DEPLOYMENT_ID ? runInPrivateFunction : runWithSecret;

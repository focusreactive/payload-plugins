import { setTimeout } from "node:timers/promises";

import { safeEqual } from "@focus-reactive/payload-plugin-guard";
import { unstable_cache } from "next/cache.js";
import { getPayload, type SanitizedConfig } from "payload";

import { NEXT_DUE_DEADLINE_MS, PLUGIN_NAME } from "../constants";
import { invalidateNextDue, nextDueTag } from "../invalidateNextDue";
import { runDueSchedules } from "../runDueSchedules";
import { type RunSettings, runSettingsOf } from "../runSettings";

type ConfigInput = SanitizedConfig | Promise<SanitizedConfig>;

const STATUS_TEXT = { 401: "Unauthorized", 404: "Not Found", 500: "Internal Server Error" };

const fail = (status: keyof typeof STATUS_TEXT) =>
  Response.json({ error: STATUS_TEXT[status] }, { status });

const presentsSecret = (authorization: string, secret: string) =>
  safeEqual(authorization, `Bearer ${secret}`);

const deadlinePassed = async (signal: AbortSignal): Promise<never> => {
  await setTimeout(NEXT_DUE_DEADLINE_MS, undefined, { signal });
  throw new Error(`[${PLUGIN_NAME}] the next due time took over ${NEXT_DUE_DEADLINE_MS} ms`);
};

const beforeDeadline = async <T>(work: Promise<T>): Promise<T> => {
  const deadline = new AbortController();
  try {
    return await Promise.race([work, deadlinePassed(deadline.signal)]);
  } finally {
    deadline.abort();
  }
};

const cachedNextDue = (config: ConfigInput, settings: RunSettings) =>
  unstable_cache(
    async () => {
      const payload = await getPayload({ config });
      return { nextDue: await beforeDeadline(settings.nextDue(payload)) };
    },
    [PLUGIN_NAME, "next-due", settings.queue],
    { revalidate: settings.cacheLifetimeSeconds, tags: [nextDueTag(settings.queue)] }
  )();

const isDueOrUnknown = async (config: ConfigInput, settings: RunSettings) => {
  try {
    const { nextDue } = await cachedNextDue(config, settings);
    return nextDue !== null && Date.parse(nextDue) <= Date.now();
  } catch {
    return true;
  }
};

const runWhenDue = async (config: ConfigInput, settings: RunSettings) => {
  if (!(await isDueOrUnknown(config, settings))) {
    return;
  }
  const payload = await getPayload({ config });
  await runDueSchedules(payload, settings.queue);
  invalidateNextDue(payload);
};

export const runScheduledPublish = async ({ config }: { config: ConfigInput }): Promise<void> => {
  const settings = runSettingsOf(await config);
  if (!settings) {
    throw new Error(`[${PLUGIN_NAME}] The Payload config does not have schedulePublicationPlugin`);
  }
  await runWhenDue(config, settings);
};

export const scheduledPublishRoute =
  ({ config }: { config: ConfigInput }) =>
  async (request: Request): Promise<Response> => {
    const authorization = request.headers.get("authorization") ?? "";
    const settings = runSettingsOf(await config);
    if (!settings?.secret) {
      return fail(404);
    }
    if (!presentsSecret(authorization, settings.secret)) {
      return fail(401);
    }
    try {
      await runWhenDue(config, settings);
      return Response.json({ ok: true });
    } catch (error) {
      console.error(`[${PLUGIN_NAME}] Running the scheduled publish queue failed:`, error);
      return fail(500);
    }
  };

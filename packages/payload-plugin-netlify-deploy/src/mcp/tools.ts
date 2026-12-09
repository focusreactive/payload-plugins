import { fenceUntrusted, GuardError, type Guard } from "@focus-reactive/payload-plugin-guard";
import type { PayloadRequest } from "payload";
import { z } from "zod";

import { build } from "../endpoints/build.js";
import { discard } from "../endpoints/discard.js";
import { readLog } from "../endpoints/log.js";
import { publish } from "../endpoints/publish.js";
import { readStatus } from "../endpoints/status.js";
import { parseDeploy, parseTarget } from "../endpoints/target.js";
import { DEPLOY_ID } from "../lib/constants.js";
import type {
  DeployLog,
  DeployStatus,
  DeploySummary,
  NetlifyDeployCapability,
  NetlifyDeployOptions,
} from "../types.js";
import { NETLIFY_SKILL } from "./skill.js";
import { fenceOrNull, UNTRUSTED_NOTICE } from "./untrusted.js";

const MAX_LOG_LINES = 200;
const MAX_LOG_LINE_CHARS = 400;

const fenceSummary = (deploy: DeploySummary) => ({
  ...deploy,
  title: fenceOrNull(deploy.title),
  startedBy: fenceOrNull(deploy.startedBy),
  errorMessage: fenceOrNull(deploy.errorMessage),
});

const statusAnswer = (status: DeployStatus) => ({
  ...status,
  current: status.current && fenceSummary(status.current),
  recent: status.recent.map(fenceSummary),
  changes: status.changes.map((change) => ({ ...change, label: fenceUntrusted(change.label) })),
  untrustedText: UNTRUSTED_NOTICE,
});

const logAnswer = ({ lines, done }: DeployLog) => {
  const text = lines
    .slice(-MAX_LOG_LINES)
    .map((line) => `${line.at} ${line.level} ${line.text.slice(0, MAX_LOG_LINE_CHARS)}`)
    .join("\n");
  return { done, log: fenceUntrusted(text), untrustedText: UNTRUSTED_NOTICE };
};

const documentShape = (options: NetlifyDeployOptions): z.ZodRawShape =>
  options.collections?.length
    ? {
        collection: z.enum(options.collections as [string, ...string[]]).optional(),
        id: z.union([z.string().max(64), z.number().int()]).optional(),
      }
    : {};

export const registerNetlifyTools = (
  guard: Guard<NetlifyDeployCapability>,
  options: NetlifyDeployOptions
) => {
  const target = parseTarget(guard.slug);
  const deploy = parseDeploy(guard.slug);
  const documents = documentShape(options);
  const deployShape = { ...documents, deployId: z.string().regex(DEPLOY_ID) };
  const withSystem = <A extends { req: PayloadRequest }>(args: A) => ({
    ...args,
    system: (reason: string) => guard.system(args.req, reason),
  });

  guard.tool({
    name: "getStatus",
    capability: "viewStatus",
    description:
      "Shows the Netlify site: whether a build is running, the latest deploys with their ids, and the saved changes the next build would carry. Read the netlify-deploy skill first.",
    parameters: documents,
    input: target,
    handler: async (args) => statusAnswer(await readStatus(options)(withSystem(args))),
  });

  guard.tool({
    name: "getBuildLog",
    capability: "viewLog",
    description: `Reads the end of one deploy's build log, at most ${MAX_LOG_LINES} lines. Read the netlify-deploy skill first.`,
    parameters: deployShape,
    input: deploy,
    handler: async (args) => logAnswer(await readLog(options)(withSystem(args))),
  });

  guard.tool({
    name: "startBuild",
    capability: "build",
    description:
      "Starts a build of the site. It makes a preview and does not change the live site. Read the netlify-deploy skill first.",
    parameters: documents,
    input: target,
    handler: async (args) => {
      const startedBy = args.req.user?.id;
      if (startedBy === undefined) {
        throw new GuardError(401, "Sign in to start a build");
      }
      return await build(options)({ ...withSystem(args), startedBy });
    },
  });

  guard.tool({
    name: "publishDeploy",
    capability: "publish",
    description:
      "Puts a finished build live for site visitors. Ask the user first. Read the netlify-deploy skill first.",
    parameters: deployShape,
    input: deploy,
    handler: async (args) => await publish(options)(withSystem(args)),
  });

  guard.tool({
    name: "discardDeploy",
    capability: "discard",
    description:
      "Cancels a running build or deletes a finished preview. Never touches the live deploy. Read the netlify-deploy skill first.",
    parameters: deployShape,
    input: deploy,
    handler: async (args) => await discard(options)(withSystem(args)),
  });

  guard.skill(NETLIFY_SKILL);
};

import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const PROFILE = dirname(fileURLToPath(import.meta.url));

export const KIT = join(PROFILE, "../..");
export const STAND = process.env.VIDEO_STAND ?? join(homedir(), ".t3/worktrees/payload-plugins/video-stand");
export const BASE = process.env.VIDEO_BASE ?? "http://localhost:3333";
export const brand = { ours: join(PROFILE, "brand/fr-logo.svg"), partner: join(PROFILE, "brand/payload-logo.svg") };
export const requireStand = createRequire(join(STAND, "package.json"));

const readEnv = (file) =>
  existsSync(file)
    ? Object.fromEntries(
        readFileSync(file, "utf-8")
          .split("\n")
          .filter((line) => /^[A-Z_]+=/.test(line))
          .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1).replace(/^"|"$/g, "")])
      )
    : {};

export const env = {
  ...readEnv(join(STAND, "apps/cms/.env.local")),
  ...readEnv(join(STAND, "apps/cms/.video-credentials")),
  ...process.env,
};
